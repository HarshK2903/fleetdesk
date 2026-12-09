import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {MongoMemoryServer} from 'mongodb-memory-server';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import {createApp} from '../src/app.js';
import {User,Driver,Vehicle,Trip} from '../src/models.js';
let mongo,app,admin,dispatcher,other,driver,vehicle,tripId;
const auth=token=>({Authorization:'Bearer '+token});
const review={decision:'approved',note:'Checked at depot',inspection:{documents:true,vehicle:true,cargo:true}};
const trip=()=>({customer:'Test Customer',customerPhone:'9876543210',source:'Mumbai',destination:'Pune',goods:'Textiles',weight:8,fare:18000,advance:5000,distance:150,departure:new Date(Date.now()+86400000).toISOString(),expectedArrival:new Date(Date.now()+172800000).toISOString(),driver:driver.id,vehicle:vehicle.id,notes:'Keep dry'});
before(async()=>{
 mongo=await MongoMemoryServer.create();
 await mongoose.connect(mongo.getUri());
 await Promise.all([User.init(),Driver.init(),Vehicle.init(),Trip.init()]);
 app=createApp({secret:'test-secret-with-at-least-32-characters-long'});
 const password=await bcrypt.hash('TestPassword123!',4);
 for(const [name,email,role] of [['Admin','admin@test.com','admin'],['Dispatcher','dispatch@test.com','dispatcher'],['Other','other@test.com','dispatcher']])await User.create({name,email,role,password});
 async function login(email){const r=await request(app).post('/api/auth/login').send({email,password:'TestPassword123!'}).expect(200);return r.body.token;}
 admin=await login('admin@test.com');dispatcher=await login('dispatch@test.com');other=await login('other@test.com');
 driver=await Driver.create({name:'Test Driver',phone:'9876543210',license:'DL-123',licenseExpiry:new Date(Date.now()+365*86400000)});
 vehicle=await Vehicle.create({registration:'MH 01 AA 1234',type:'Truck',capacity:20,insuranceExpiry:new Date(Date.now()+365*86400000)});
});
after(async()=>{await mongoose.disconnect();if(mongo)await mongo.stop();});
test('Unauthenticated requests and invalid credentials are rejected',async()=>{
 await request(app).get('/api/trips').expect(401);
 await request(app).post('/api/auth/login').send({email:'admin@test.com',password:'wrong'}).expect(401);
});
test('Dispatcher cannot create accounts or read the user directory',async()=>{
 await request(app).post('/api/users').set(auth(dispatcher)).send({}).expect(403);
 await request(app).get('/api/users').set(auth(dispatcher)).expect(403);
 const r=await request(app).get('/api/users').set(auth(admin)).expect(200);
 assert.equal(r.body[0].password,undefined);
});
test('Input validation catches over-capacity, invalid advance and route',async()=>{
 await request(app).post('/api/trips').set(auth(dispatcher)).send({...trip(),weight:25}).expect(400);
 await request(app).post('/api/trips').set(auth(dispatcher)).send({...trip(),advance:20000}).expect(400);
 await request(app).post('/api/trips').set(auth(dispatcher)).send({...trip(),destination:'Mumbai'}).expect(400);
});
test('Dispatcher submits a trip and reserves its driver and vehicle',async()=>{
 const r=await request(app).post('/api/trips').set(auth(dispatcher)).send({...trip(),status:'approved'}).expect(201);
 tripId=r.body._id;assert.equal(r.body.status,'pending');assert.equal(r.body.driver.name,'Test Driver');
 const d=await request(app).get('/api/drivers').set(auth(dispatcher)).expect(200);
 assert.equal(d.body[0].available,false);
 await request(app).post('/api/trips').set(auth(dispatcher)).send(trip()).expect(409);
});
test('Dispatcher sees only own trips and cannot approve or skip approval',async()=>{
 const r=await request(app).get('/api/trips').set(auth(other)).expect(200);assert.equal(r.body.length,0);
 await request(app).patch('/api/trips/'+tripId+'/review').set(auth(dispatcher)).send(review).expect(403);
 await request(app).patch('/api/trips/'+tripId+'/status').set(auth(dispatcher)).send({status:'in_transit'}).expect(409);
 await request(app).patch('/api/trips/'+tripId+'/status').set(auth(other)).send({status:'cancelled'}).expect(409);
});
test('Approval requires every inspection check; repeated reviews conflict',async()=>{
 await request(app).patch('/api/trips/'+tripId+'/review').set(auth(admin)).send({...review,inspection:{documents:true,vehicle:false,cargo:true}}).expect(400);
 const r=await request(app).patch('/api/trips/'+tripId+'/review').set(auth(admin)).send(review).expect(200);assert.equal(r.body.status,'approved');
 await request(app).patch('/api/trips/'+tripId+'/review').set(auth(admin)).send(review).expect(409);
});
test('Approved trip starts, completes, releases resources and keeps audit history',async()=>{
 await request(app).patch('/api/trips/'+tripId+'/status').set(auth(dispatcher)).send({status:'completed'}).expect(409);
 await request(app).patch('/api/trips/'+tripId+'/status').set(auth(dispatcher)).send({status:'in_transit'}).expect(200);
 const r=await request(app).patch('/api/trips/'+tripId+'/status').set(auth(dispatcher)).send({status:'completed',note:'Delivered safely'}).expect(200);
 assert.equal(r.body.reserved,false);assert.deepEqual(r.body.history.map(h=>h.action),['submitted','approved','in_transit','completed']);
 const d=await request(app).get('/api/drivers').set(auth(dispatcher)).expect(200);assert.equal(d.body[0].available,true);
});
test('Rejection requires a reason and releases the assignment',async()=>{
 const r=await request(app).post('/api/trips').set(auth(dispatcher)).send(trip()).expect(201);
 await request(app).patch('/api/trips/'+r.body._id+'/review').set(auth(admin)).send({...review,decision:'rejected',note:''}).expect(400);
 const result=await request(app).patch('/api/trips/'+r.body._id+'/review').set(auth(admin)).send({...review,decision:'rejected',note:'Cargo packaging is damaged'}).expect(200);
 assert.equal(result.body.reserved,false);assert.equal(result.body.history.at(-1).note,'Cargo packaging is damaged');
});
test('Expired documents block a new assignment',async()=>{
 await Driver.updateOne({_id:driver.id},{$set:{licenseExpiry:new Date(Date.now()-86400000)}});
 await request(app).post('/api/trips').set(auth(dispatcher)).send(trip()).expect(400);
});

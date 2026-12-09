import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import {User,Driver,Vehicle,Trip} from './models.js';
await mongoose.connect(process.env.MONGODB_URI||'mongodb://127.0.0.1:27017/fleetdesk');
try{
for(const [role,name,email,key] of [['admin','Ankit Singh','admin@fleetdesk.local','SEED_ADMIN_PASSWORD'],['dispatcher','Riya Sharma','dispatcher@fleetdesk.local','SEED_DISPATCHER_PASSWORD']]){
const password=process.env[key];if(!password||password.length<10)throw new Error(key+' must contain at least 10 characters');
if(!await User.exists({email}))await User.create({name,email,role,password:await bcrypt.hash(password,12)});
}
const expiry=new Date();expiry.setFullYear(expiry.getFullYear()+2);
for(const [name,phone,license] of [['Rajesh Kumar','9876543210','DL-0420210012345'],['Amit Patel','9876543211','GJ-0120220034567'],['Suresh Yadav','9876543212','UP-3220200078901']])await Driver.updateOne({license},{$setOnInsert:{name,phone,license,licenseExpiry:expiry,address:'India'}},{upsert:true});
for(const [registration,type,capacity] of [['MH 04 AB 1234','Container truck',20],['GJ 01 CD 5678','Flatbed truck',25],['DL 01 EF 9012','Mini truck',5]])await Vehicle.updateOne({registration},{$setOnInsert:{registration,type,capacity,insuranceExpiry:expiry}},{upsert:true});
if(!await Trip.exists({})){
const driver=await Driver.findOne({name:'Rajesh Kumar'}),vehicle=await Vehicle.findOne({registration:'MH 04 AB 1234'}),dispatcher=await User.findOne({role:'dispatcher'});
await Trip.create({reference:'FD-DEMO001',customer:'Meridian Textiles',customerPhone:'9876501234',source:'Mumbai, Maharashtra',destination:'Pune, Maharashtra',goods:'Packaged textiles',weight:8.5,fare:18500,advance:5000,distance:148,departure:new Date(Date.now()+86400000),expectedArrival:new Date(Date.now()+172800000),driver:driver.id,vehicle:vehicle.id,createdBy:dispatcher.id,notes:'Keep cargo dry. Call warehouse 30 minutes before arrival.',history:[{action:'submitted',actor:dispatcher.id,note:'Ready for admin inspection'}]});
}
console.log('Seed complete. Login emails: admin@fleetdesk.local and dispatcher@fleetdesk.local. Use passwords from server/.env.');
}finally{await mongoose.disconnect();}

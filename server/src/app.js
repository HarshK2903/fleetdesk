import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {User,Driver,Vehicle,Trip} from './models.js';
import {driverInput,vehicleInput,tripInput,reviewInput} from './validation.js';
export function createApp({secret,origin='http://localhost:5173'}){
if(!secret||secret.length<32)throw new Error('JWT_SECRET must contain at least 32 characters');
const app=express();
app.use(helmet(),cors({origin:origin.split(',')}),express.json({limit:'100kb'}));
app.get('/api/health',(_req,res)=>res.status(mongoose.connection.readyState===1?200:503).json({status:mongoose.connection.readyState===1?'ok':'database unavailable'}));
app.post('/api/auth/login',rateLimit({windowMs:900000,limit:30,standardHeaders:'draft-7',legacyHeaders:false}),async(req,res)=>{
const {email,password}=z.object({email:z.string().email(),password:z.string().min(1).max(128)}).parse(req.body);
const user=await User.findOne({email:email.toLowerCase()}).select('+password');
if(!user||!await bcrypt.compare(password,user.password))return res.status(401).json({message:'Incorrect email or password'});
res.json({token:jwt.sign({sub:user.id},secret,{expiresIn:'8h'}),user:{_id:user.id,name:user.name,email:user.email,role:user.role}});
});
app.use('/api',async(req,res,next)=>{
try{const token=req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];const payload=jwt.verify(token||'',secret,{algorithms:['HS256']});req.user=await User.findById(payload.sub);if(!req.user)return res.status(401).json({message:'Please sign in again'});next();}
catch{return res.status(401).json({message:'Session expired. Please sign in again'});}
});
const admin=(req,res,next)=>req.user.role==='admin'?next():res.status(403).json({message:'Administrator access required'});
const scope=req=>req.user.role==='admin'?{}:{createdBy:req.user.id};
const populated=q=>q.populate('driver vehicle').populate('createdBy','name email').populate('history.actor','name');
app.get('/api/auth/me',(req,res)=>res.json(req.user));
app.get('/api/users',admin,async(_req,res)=>res.json(await User.find().sort({createdAt:-1})));
app.post('/api/users',admin,async(req,res)=>{
const data=z.object({name:z.string().trim().min(2).max(100),email:z.string().email().transform(v=>v.toLowerCase()),password:z.string().min(10).max(128),role:z.enum(['admin','dispatcher'])}).parse(req.body);
const u=await User.create({...data,password:await bcrypt.hash(data.password,12)});res.status(201).json({_id:u.id,name:u.name,email:u.email,role:u.role});
});
for(const [route,Model,schema] of [['drivers',Driver,driverInput],['vehicles',Vehicle,vehicleInput]]){
app.get('/api/'+route,async(_req,res)=>{const records=await Model.find().sort({createdAt:-1}).lean(),field=route==='drivers'?'driver':'vehicle',busy=await Trip.find({reserved:true}).select(field),reserved=new Set(busy.map(t=>String(t[field])));res.json(records.map(r=>({...r,available:!reserved.has(String(r._id))})));});
app.post('/api/'+route,async(req,res)=>res.status(201).json(await Model.create(schema.parse(req.body))));
}
app.get('/api/trips',async(req,res)=>res.json(await populated(Trip.find(scope(req)).sort({createdAt:-1}))));
app.post('/api/trips',async(req,res)=>{
const data=tripInput.parse(req.body),[driver,vehicle]=await Promise.all([Driver.findById(data.driver),Vehicle.findById(data.vehicle)]);
if(!driver||!vehicle)return res.status(400).json({message:'Choose an existing driver and vehicle'});
if(vehicle.capacity<data.weight)return res.status(400).json({message:'Cargo exceeds vehicle capacity'});
if(new Date(data.departure)<new Date())return res.status(400).json({message:'Departure must be in the future'});
if(driver.licenseExpiry<new Date(data.expectedArrival)||vehicle.insuranceExpiry<new Date(data.expectedArrival))return res.status(400).json({message:'Driver licence and vehicle insurance must be valid through arrival'});
const trip=await Trip.create({...data,reference:'FD-'+randomUUID().slice(0,8).toUpperCase(),createdBy:req.user.id,history:[{action:'submitted',actor:req.user.id,note:'Submitted for inspection'}]});
res.status(201).json(await populated(Trip.findById(trip.id)));
});
app.patch('/api/trips/:id/review',admin,async(req,res)=>{
const d=reviewInput.parse(req.body),trip=await populated(Trip.findOneAndUpdate({_id:req.params.id,status:'pending'},{$set:{status:d.decision,inspection:d.inspection,reserved:d.decision==='approved'},$push:{history:{action:d.decision,note:d.note,actor:req.user.id}}},{new:true,runValidators:true}));
if(!trip)return res.status(409).json({message:'Trip is no longer awaiting approval'});res.json(trip);
});
app.patch('/api/trips/:id/status',async(req,res)=>{
const {status,note}=z.object({status:z.enum(['in_transit','completed','cancelled']),note:z.string().trim().max(2000).default('')}).parse(req.body),allowed={in_transit:['approved'],completed:['in_transit'],cancelled:['pending','approved']};
const trip=await populated(Trip.findOneAndUpdate({_id:req.params.id,...scope(req),status:{$in:allowed[status]}},{$set:{status,reserved:status==='in_transit'},$push:{history:{action:status,note,actor:req.user.id}}},{new:true,runValidators:true}));
if(!trip)return res.status(409).json({message:'This status change is not allowed or the trip is not assigned to you'});res.json(trip);
});
app.use('/api',(_req,res)=>res.status(404).json({message:'API endpoint not found'}));
app.use((err,_req,res,_next)=>{
if(err instanceof z.ZodError)return res.status(400).json({message:err.issues.map(i=>(i.path.join('.')?i.path.join('.')+': ':'')+i.message).join('; ')});
if(err.code===11000)return res.status(409).json({message:'Driver or vehicle is already assigned, or this record already exists'});
if(err.name==='CastError')return res.status(400).json({message:'Invalid record ID'});
if(err.type==='entity.parse.failed')return res.status(400).json({message:'Invalid JSON'});
console.error(err.message);res.status(500).json({message:'Unexpected server error'});
});
return app;
}

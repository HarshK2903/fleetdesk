import 'dotenv/config';
import mongoose from 'mongoose';
import express from 'express';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
import {createApp} from './app.js';
import {User,Driver,Vehicle,Trip} from './models.js';
const app=createApp({secret:process.env.JWT_SECRET,origin:process.env.CLIENT_ORIGIN});
await mongoose.connect(process.env.MONGODB_URI||'mongodb://127.0.0.1:27017/fleetdesk');
await Promise.all([User.init(),Driver.init(),Vehicle.init(),Trip.init()]);
const dist=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../client/dist');
if(existsSync(dist)){app.use(express.static(dist));app.get('/{*path}',(_req,res)=>res.sendFile(path.join(dist,'index.html')));}
const server=app.listen(process.env.PORT||5000,()=>console.log('FleetDesk ready on http://localhost:'+(process.env.PORT||5000)));
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(async()=>{await mongoose.disconnect();process.exit(0);}));


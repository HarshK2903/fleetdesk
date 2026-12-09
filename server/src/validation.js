import {z} from 'zod';
const text=z.string().trim().min(2).max(200), phone=z.string().trim().regex(/^[+\d ()-]{7,20}$/,'Enter a valid phone number'),date=z.string().datetime({offset:true}),id=z.string().regex(/^[a-f\d]{24}$/i,'Invalid record ID');
export const driverInput=z.object({name:text,phone,license:text.transform(v=>v.toUpperCase()),licenseExpiry:date,address:z.string().trim().max(500).default('')});
export const vehicleInput=z.object({registration:text.transform(v=>v.toUpperCase()),type:text,capacity:z.number().positive().max(200),insuranceExpiry:date});
export const tripInput=z.object({customer:text,customerPhone:phone,source:text,destination:text,goods:text,weight:z.number().positive().max(200),fare:z.number().positive().max(100000000),advance:z.number().nonnegative().default(0),distance:z.number().positive().max(20000),departure:date,expectedArrival:date,driver:id,vehicle:id,notes:z.string().trim().max(2000).default('')}).superRefine((v,c)=>{
if(v.source.toLowerCase()===v.destination.toLowerCase())c.addIssue({code:'custom',message:'Destination must differ from source'});
if(new Date(v.expectedArrival)<=new Date(v.departure))c.addIssue({code:'custom',message:'Arrival must be after departure'});
if(v.advance>v.fare)c.addIssue({code:'custom',message:'Advance cannot exceed fare'});
});
export const reviewInput=z.object({decision:z.enum(['approved','rejected']),note:z.string().trim().max(2000).default(''),inspection:z.object({documents:z.boolean(),vehicle:z.boolean(),cargo:z.boolean()})}).superRefine((v,c)=>{
if(v.decision==='approved'&&!Object.values(v.inspection).every(Boolean))c.addIssue({code:'custom',message:'Complete all inspection checks before approval'});
if(v.decision==='rejected'&&v.note.length<3)c.addIssue({code:'custom',message:'A rejection reason is required'});
});

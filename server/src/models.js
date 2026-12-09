import mongoose from 'mongoose';
const {Schema,model}=mongoose, opts={timestamps:true};
export const User=model('User',new Schema({name:{type:String,required:true},email:{type:String,unique:true,required:true,lowercase:true},password:{type:String,required:true,select:false},role:{type:String,enum:['admin','dispatcher'],required:true}},opts));
export const Driver=model('Driver',new Schema({name:{type:String,required:true},phone:{type:String,required:true},license:{type:String,unique:true,required:true},licenseExpiry:{type:Date,required:true},address:String},opts));
export const Vehicle=model('Vehicle',new Schema({registration:{type:String,unique:true,required:true},type:{type:String,required:true},capacity:{type:Number,required:true},insuranceExpiry:{type:Date,required:true}},opts));
const tripSchema=new Schema({
reference:{type:String,unique:true,required:true},customer:String,customerPhone:String,source:String,destination:String,goods:String,weight:Number,fare:Number,advance:Number,distance:Number,departure:Date,expectedArrival:Date,
driver:{type:Schema.Types.ObjectId,ref:'Driver',required:true},vehicle:{type:Schema.Types.ObjectId,ref:'Vehicle',required:true},createdBy:{type:Schema.Types.ObjectId,ref:'User',required:true},
status:{type:String,enum:['pending','approved','rejected','in_transit','completed','cancelled'],default:'pending'},reserved:{type:Boolean,default:true},notes:String,
inspection:{documents:Boolean,vehicle:Boolean,cargo:Boolean},
history:[{action:String,note:String,actor:{type:Schema.Types.ObjectId,ref:'User'},at:{type:Date,default:Date.now}}]},opts);
tripSchema.index({driver:1},{unique:true,partialFilterExpression:{reserved:true}});
tripSchema.index({vehicle:1},{unique:true,partialFilterExpression:{reserved:true}});
export const Trip=model('Trip',tripSchema);

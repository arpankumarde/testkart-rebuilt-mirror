import {validate,fieldsSchema,type Field} from "./teachForms";
import {schema} from "../endpoints/teacher/store/forms_POST.schema";
import {schema as incoming} from "../endpoints/forms/respond_POST.schema";
const f:Field={id:"a",kind:"select",required:true,label:"Session",options:["Morning","Evening"]};
describe("TeachApp forms",()=>{
 it("accepts configured options only",()=>{
  expect(validate([f],{a:"Morning"})).toEqual({a:"Morning"});
  expect(()=>validate([f],{a:"Noon"})).toThrow();
  expect(()=>validate([f],{})).toThrow();
  expect(()=>validate([f],{a:"Morning",extra:"x"})).toThrow();
 });
 it("accepts multiple choices and rejects duplicates",()=>{
  const x:Field={...f,kind:"multi"};
  expect(validate([x],{a:f.options}).a).toEqual(f.options);
  expect(()=>validate([x],{a:["Morning","Morning"]})).toThrow();
  expect(fieldsSchema.safeParse([x,x]).success).toBe(false);
 });
 it("validates phone, email and date",()=>{
  for(const kind of ["phone","email","date"] as const)expect(()=>validate([{...f,kind}],{a:"wrong"})).toThrow();
 });
 it("accepts free and standalone ₹499 submissions but rejects modified checkout parameters",()=>{
  const form={action:"save",title:"Webinar",description:"",published:true,version:0,fields:[f]};
  for(const amount of [0,499])expect(schema.safeParse({...form,amount}).success).toBe(true);
  for(const amount of [-1,0.5,123.456])expect(schema.safeParse({...form,amount}).success).toBe(false);
  const id="55555555-5555-4555-a555-555555555555";
  const submission={action:"submit",id,version:1,requestKey:id,answers:{a:"Morning"},website:"",consent:true};
  expect(incoming.safeParse(submission).success).toBe(true);
  expect(incoming.safeParse({...submission,amount:0,status:"completed"}).success).toBe(false);
 });
});
import mongoose from "mongoose"

const messageSchema = new mongoose.Schema({

 role:{
  type:String
 },

 content:{
  type:String
 }

})

const chatSchema = new mongoose.Schema({

userId:{
 type:mongoose.Schema.Types.ObjectId,
 ref:"User",
 required:true,
 index:true
},

title:{
 type:String,
 default:"New Chat"
},

sessionId:{
 type:String,
 index:true
},

 messages:[
  {
   role:{
    type:String,
    enum:["user","assistant","system"],
    required:true
   },
   content:{
    type:String,
    required:true
   },
   localAction:{
    kind:{type:String,enum:["system","file"]},
    target:{type:String},
    label:{type:String},
    confidence:{type:String,enum:["high","medium"]}
   },
   localActionStatus:{
    type:String,
    enum:["pending","opening","opened","cancelled","failed"]
   }
  }
 ]

},{timestamps:true})

export default mongoose.model("Chat",chatSchema)
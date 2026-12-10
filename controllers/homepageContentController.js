const Content=require('../models/HomepageContent');
const removeUploadedFile=require('../utils/uploadedFile');
const fail=require('../utils/controllerError');
const CATEGORY_KEYS=['fresh','oriental','woody'];
const get=async()=>await Content.findOne()||await Content.create({});
exports.publicContent=async(req,res)=>{try{
 const d=await Content.findOne().lean();
 const fragranceTypes=(d?.fragranceTypes||[]).filter(x=>x.isActive!==false).sort((x,y)=>x.order-y.order);
 const savedCards=new Map((d?.categoryCards||[]).map(x=>[x.key,x]));
 const legacyMap={fresh:'clothing',oriental:'perfume',woody:'bakery'};
 const categoryCards=CATEGORY_KEYS.map(key=>savedCards.get(key)||savedCards.get(legacyMap[key])||({key,imageUrl:'',focalPoint:undefined,title:'',link:'',isActive:true})).map((card,index)=>({...card.toObject?.()||card,key:CATEGORY_KEYS[index],link:card.link||`/shop?family=${CATEGORY_KEYS[index]}`}));
 res.json({success:true,fragranceTypes,categoryCards,landingImage:{imageUrl:d?.landingImage?.imageUrl||''}});
}catch(e){fail(res,e);}};
exports.manage=async(req,res)=>{try{
 const d=await Content.findOne().lean();
 const fragranceTypes=(d?.fragranceTypes||[]).sort((x,y)=>x.order-y.order);
 res.json({success:true,fragranceTypes,landingImage:{imageUrl:d?.landingImage?.imageUrl||''}});
}catch(e){fail(res,e);}};
exports.saveType=async(req,res)=>{
 try {
  const d=await get(),id=req.params.id,x=id?d.fragranceTypes.id(id):d.fragranceTypes.create({});
  if(!x){if(req.file)await removeUploadedFile(req.file);return res.status(404).json({success:false,message:'Perfume type not found.'});}
  const key=String(req.body.key??x.key??'').trim().toLowerCase();
  const nameEn=String(req.body.nameEn??x.nameEn??'').trim();
  const nameAr=String(req.body.nameAr??x.nameAr??'').trim();
  if(!key||!nameEn||!nameAr){if(req.file)await removeUploadedFile(req.file);return res.status(400).json({success:false,message:'Enter the type key and both names.'});}
  if(!/^[a-z0-9][a-z0-9_-]*$/.test(key)){if(req.file)await removeUploadedFile(req.file);return res.status(400).json({success:false,message:'Use English letters, numbers, dashes, or underscores for the key.'});}
  const duplicate=d.fragranceTypes.find(type=>type.key===key&&String(type._id)!==String(id||''));
  if(duplicate){if(req.file)await removeUploadedFile(req.file);return res.status(409).json({success:false,message:'A perfume type with this key already exists.'});}
  const old=x.imageUrl,imageUrl=req.file?(req.file.publicPath||'/uploads/'+req.file.filename):(req.body.imageUrl??x.imageUrl??'');
  Object.assign(x,{key,nameEn,nameAr,imageUrl,order:req.body.order===undefined?x.order:Number(req.body.order),isActive:req.body.isActive===undefined?x.isActive:req.body.isActive==='true'});
  if(!id)d.fragranceTypes.push(x);
  await d.save();
  if(req.file&&old!==imageUrl)await removeUploadedFile(old);
  res.status(id?200:201).json({success:true,type:x});
 } catch(e) { if(req.file)await removeUploadedFile(req.file);fail(res,e); }
};
exports.deleteType=async(req,res)=>{try{const d=await Content.findOne(),x=d?.fragranceTypes.id(req.params.id);if(!x)return res.status(404).json({success:false,message:'Perfume type not found.'});const url=x.imageUrl;x.deleteOne();await d.save();await removeUploadedFile(url);res.json({success:true});}catch(e){fail(res,e);}};
exports.saveCategoryCard=async(req,res)=>{try{const key=String(req.params.key||'').trim().toLowerCase();if(!CATEGORY_KEYS.includes(key)){if(req.file)await removeUploadedFile(req.file);return res.status(404).json({success:false,message:'Category card not found.'});}const d=await get();if(!Array.isArray(d.categoryCards))d.categoryCards=[];let card=d.categoryCards.find(x=>x.key===key);if(!card){card={key,imageUrl:'',isActive:true};d.categoryCards.push(card);}const old=card.imageUrl;const imageUrl=req.file?(req.file.publicPath||'/uploads/'+req.file.filename):(req.body.imageUrl??old??'');let focalPoint=card.focalPoint;if(req.body.focalPoint!==undefined){try{focalPoint=JSON.parse(req.body.focalPoint);if(!focalPoint||!Number.isFinite(Number(focalPoint.x))||!Number.isFinite(Number(focalPoint.y))||Number(focalPoint.x)<0||Number(focalPoint.x)>100||Number(focalPoint.y)<0||Number(focalPoint.y)>100)throw Error();focalPoint={x:Number(focalPoint.x),y:Number(focalPoint.y)};}catch{if(req.file)await removeUploadedFile(req.file);return res.status(400).json({success:false,message:'Focal point x and y must be percentages from 0 to 100.'});}}const isActive=req.body.isActive===undefined?card.isActive:req.body.isActive==='true';Object.assign(card,{imageUrl,focalPoint,title:String(req.body.title??card.title??''),link:String(req.body.link??card.link??`/shop?family=${key}`),isActive});await d.save();if(req.file&&old!==imageUrl)await removeUploadedFile(old);res.json({success:true,categoryCard:card});}catch(e){if(req.file)await removeUploadedFile(req.file);fail(res,e);}};
exports.saveLandingImage=async(req,res)=>{try{if(!req.file)return res.status(400).json({success:false,message:'Choose an image.'});const d=await get(),old=d.landingImage?.imageUrl,imageUrl=req.file.publicPath||'/uploads/'+req.file.filename;d.landingImage={imageUrl};await d.save();if(old&&old!==imageUrl)await removeUploadedFile(old);res.json({success:true,landingImage:d.landingImage});}catch(e){if(req.file)await removeUploadedFile(req.file);fail(res,e);}};

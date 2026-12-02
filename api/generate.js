module.exports = async (req,res)=>{
 if(req.method!=='POST') return res.status(405).end();
 const key=process.env.OPENAI_API_KEY;if(!key)return res.status(500).json({error:'Falta OPENAI_API_KEY'});
 const {action,topic,seconds,scene,style,format,voice,tone,speed}=req.body||{};
 async function call(path,body){const r=await fetch('https://api.openai.com/v1/'+path,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw Error((await r.json()).error?.message||'Error API');return r;}
 const styles={realista:"fotografía realista",documental:"documental cinematográfico",caricatura:"caricatura educativa colorida"};
 try{
 if(action==='script'){
 const n=seconds===30?3:seconds===90?9:6;
 const r=await call('responses',{model:process.env.OPENAI_MODEL||'gpt-6-luna',input:`Crea un guion educativo en español sobre ${String(topic).slice(0,500)}. Devuelve únicamente JSON con clave scenes, exactamente ${n} objetos con narration (20-24 palabras) e image (descripción visual detallada, estilo ${styles[style]||"educativo"}, sin caras ni texto). ${style==="vector"?`Además en cada escena incluye title breve, bg color hexadecimal y objects: lista de 8 a 18 figuras vectoriales para representar visualmente el concepto, coordenadas en lienzo 360x640, área útil y=120 a 510. Cada figura tiene type (ellipse,rect,path), x,y,w,h,fill hexadecimal, delay entre 0 y 0.7, motion (pop,drop,grow,draw,rotate,fade). Para path incluye d con comandos SVG relativos a x,y y closed booleano. Usa formas detalladas, capas, flechas y movimientos que expliquen físicamente el proceso. Sin código ejecutable.`:""}`,text:{format:{type:'json_object'}}});const j=await r.json();const t=j.output.flatMap(x=>x.content||[]).find(x=>x.type==='output_text');const data=JSON.parse(t.text);if(!Array.isArray(data.scenes)||data.scenes.length!==n)throw Error('Guion inválido');return res.json(data);
 }
 if(action==='image') {const r=await call('images/generations',{model:process.env.OPENAI_IMAGE_MODEL||'gpt-image-2.5-flare',prompt:String(scene).slice(0,1500)+'; '+(styles[style]||'ilustración educativa')+', sin letras ni rostros',size:format==='vertical'?'1024x1536':format==='square'?'1024x1024':'1536x1024',quality:'low',output_format:'jpeg'});const j=await r.json();return res.json({image:j.data[0].b64_json});}
 if(action==='audio'){const r=await call('audio/speech',{model:process.env.OPENAI_TTS_MODEL||'gpt-4o-mini-tts',voice:['cedar','onyx','nova','coral','marin','alloy'].includes(voice)?voice:'onyx',speed:[0.85,1,1.15].includes(speed)?speed:1,instructions:'Español latinoamericano, pronunciación clara. Tono '+({educativo:'didáctico',infantil:'alegre y sencillo para niños',documental:'sereno y narrativo',profesional:'formal',dinamico:'enérgico'}[tone]||'didáctico'),input:String(scene).slice(0,600),response_format:'mp3'});res.setHeader('Content-Type','audio/mpeg');return res.send(Buffer.from(await r.arrayBuffer()));}
 return res.status(400).json({error:'Acción inválida'});
 }catch(e){return res.status(502).json({error:e.message});}
};

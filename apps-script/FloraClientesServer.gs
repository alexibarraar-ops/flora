/** CRM Flora: ficha comercial, sin datos clínicos. */
var FLORA_CRM_HEADERS=['CLIENTE_ID','NOMBRE','WHATSAPP','EMAIL','FECHA_ALTA','CONSENTIMIENTO_CONTACTO','FECHA_CONSENTIMIENTO','PREFERENCIAS','OBSERVACIONES'];
function FLORA_crmHoja_(){var h=FLORA_productosPrivadosLibro_().getSheetByName('CLIENTES');FLORA_ventasValidarEncabezados_(h,FLORA_CRM_HEADERS,'CLIENTES');return h;}
function FLORA_crmFilas_(){return FLORA_saldoFilas_(FLORA_crmHoja_(),10);}
function FLORA_crmCumpleColumna_(h){var c=h.getRange(1,10),v=String(c.getValue()||'');if(v==='CUMPLEANIOS')return;if(v||h.getLastRow()>1&&h.getRange(2,10,h.getLastRow()-1,1).getValues().some(function(r){return r[0]!=='';}))throw new Error('Columna de cumpleaños incompatible');c.setValue('CUMPLEANIOS');}
function FLORA_crmNormal_(v){return String(v||'').trim().toLowerCase().replace(/\s+/g,' ');}
function FLORA_crmTelefono_(v){var raw=String(v||'').trim();if(raw&&!/^[+0-9 ()-]+$/.test(raw))throw new Error('Revisá el WhatsApp');return raw.replace(/\D/g,'');}
function FLORA_crmTexto_(v,max){v=String(v||'').trim();if(v.length>max||/^[=+@-]/.test(v))throw new Error('Revisá los datos de contacto');return v;}
function FLORA_crmFechaCumple_(v){v=String(v||'');if(!v)return '';if(!/^\d{2}-\d{2}$/.test(v))throw new Error('Cumpleaños inválido');FLORA_finFecha_('2000-'+v);return v;}
function FLORA_crmObjeto_(r){return {id:String(r[0]),nombre:String(r[1]),whatsapp:String(r[2]||''),email:String(r[3]||''),cumple:String(r[9]||'')||String(r[7]||'').match(/^CUMPLE:(\d{2}-\d{2})$/)?.[1]||'',notas:String(r[8]||''),consentimiento:String(r[5]||'')==='SI'};}
function FLORA_crmListar(){return FLORA_crmFilas_().filter(function(r){return r[0];}).map(FLORA_crmObjeto_).sort(function(a,b){return a.nombre.localeCompare(b.nombre);});}
function FLORA_crmResolver_(id,nombre,whatsapp,obligatorio){
 var filas=FLORA_crmFilas_(),n=FLORA_crmTexto_(nombre,120),tel=FLORA_crmTelefono_(whatsapp);
 if(id){var r=filas.find(function(r){return String(r[0])===String(id);});if(!r)throw new Error('Cliente inexistente');return {id:String(r[0]),nombre:String(r[1])};}
 if(!n){if(tel)throw new Error('Ingresá el nombre del contacto');if(obligatorio)throw new Error('Identificá al cliente de la sesión');return {id:'',nombre:''};}
 if(tel&&(tel.length<7||tel.length>15))throw new Error('Revisá el WhatsApp');
 var matches=filas.filter(function(r){return r[0]&&(tel?FLORA_crmTelefono_(r[2])===tel:FLORA_crmNormal_(r[1])===FLORA_crmNormal_(n));});
 if(matches.length>1)throw new Error('Hay varios contactos con ese nombre. Ingresá el WhatsApp.');if(tel&&!matches.length){var sinTel=filas.filter(function(r){return r[0]&&!FLORA_crmTelefono_(r[2])&&FLORA_crmNormal_(r[1])===FLORA_crmNormal_(n);});if(sinTel.length===1){var idx=filas.indexOf(sinTel[0]);FLORA_crmHoja_().getRange(idx+2,3).setNumberFormat('@').setValue(tel);return {id:String(sinTel[0][0]),nombre:String(sinTel[0][1])};}if(sinTel.length>1)throw new Error('Hay varios contactos posibles');}if(matches.length===1){if(tel&&FLORA_crmNormal_(matches[0][1])!==FLORA_crmNormal_(n))throw new Error('El WhatsApp corresponde a otro nombre. Revisá el contacto.');return {id:String(matches[0][0]),nombre:String(matches[0][1])};}
 var newId='FLC-'+Utilities.getUuid(),h=FLORA_crmHoja_(),pos=h.getLastRow()+1;h.getRange(pos,3).setNumberFormat('@');h.getRange(pos,1,1,9).setValues([[newId,n,tel,'',FLORA_finFechaDisplay_(new Date()),'NO','','','']]);SpreadsheetApp.flush();return {id:newId,nombre:n};
}
function FLORA_crmGuardar(m){
 if(!m)throw new Error('Faltan datos');
 var lock=LockService.getScriptLock();if(!lock.tryLock(30000))throw new Error('Sistema ocupado');
 try{
 var h=FLORA_crmHoja_();FLORA_crmCumpleColumna_(h);var filas=FLORA_crmFilas_(),nombre=FLORA_crmTexto_(m.nombre,120),tel=FLORA_crmTelefono_(m.whatsapp),cumple=FLORA_crmFechaCumple_(m.cumple),notas=FLORA_crmTexto_(m.notas,500),email=FLORA_crmTexto_(m.email,120);
 if(!nombre||tel&&(tel.length<7||tel.length>15))throw new Error('Revisá nombre y WhatsApp');
 var i=filas.findIndex(function(r){return String(r[0])===String(m.id||'');});
 if(m.id&&i<0)throw new Error('Cliente inexistente');
 if(filas.some(function(r,j){return j!==i&&r[0]&&(tel?FLORA_crmTelefono_(r[2])===tel:FLORA_crmNormal_(r[1])===FLORA_crmNormal_(nombre));}))throw new Error('Ya existe un posible duplicado');
 var r=i>=0?filas[i].slice():['FLC-'+Utilities.getUuid(),'','','',FLORA_finFechaDisplay_(new Date()),'NO','','','',''];
 r[1]=nombre;r[2]=tel;r[3]=email;r[8]=notas;
 if(/^CUMPLE:/.test(String(r[7]||'')))r[7]='';r[9]=cumple;
 var cons=m.consentimiento===true?'SI':'NO';if(String(r[5])!==cons){r[5]=cons;r[6]=FLORA_finFechaDisplay_(new Date());}
 var pos=i>=0?i+2:h.getLastRow()+1;h.getRange(pos,3).setNumberFormat('@');h.getRange(pos,10).setNumberFormat('@');h.getRange(pos,1,1,10).setValues([r]);SpreadsheetApp.flush();return FLORA_crmObjeto_(r);
 }finally{lock.releaseLock();}
}
function FLORA_crmHistorial(id){
 var c=FLORA_crmListar().find(function(x){return x.id===id;});if(!c)throw new Error('Cliente inexistente');
 var h=FLORA_ventasHoja_(),v=FLORA_saldoFilas_(h,15),p=FLORA_productosPrivadosLibro_().getSheetByName('PRODUCTOS'),nombres={};FLORA_saldoFilas_(p,2).forEach(function(r){nombres[r[0]]=r[1];});
 var grupos={};v.filter(function(r){return String(r[14])===id;}).forEach(function(r){var k=String(r[0]),g=grupos[k]||(grupos[k]={fecha:FLORA_finFechaDisplay_(r[1]),total:0,items:[]});g.total+=Number(r[5]);g.items.push(String(nombres[r[3]]||r[3])+' × '+r[4]);});
 var ventas=Object.values(grupos).sort(function(a,b){return b.fecha.localeCompare(a.fecha);});
 var agenda=FLORA_saldoFilas_(FLORA_agendaHoja_(),12).filter(function(r){return String(r[3])===id;}).map(function(r){return {fecha:FLORA_agendaFecha_(r[1]),hora:FLORA_agendaHora_(r[2]),servicio:String(r[5]),estado:String(r[7])};}).sort(function(a,b){return b.fecha.localeCompare(a.fecha);});
 return {cliente:c,ventas:ventas,agenda:agenda,total:ventas.reduce(function(a,x){return a+x.total;},0)};
}

function FLORA_crmVentaColumna_(h){var c=h.getRange(1,15),v=String(c.getValue()||'');if(v==='CLIENTE_ID')return;if(v||h.getLastRow()>1&&h.getRange(2,15,h.getLastRow()-1,1).getValues().some(function(r){return r[0]!=='';}))throw new Error('Columna de cliente incompatible');c.setValue('CLIENTE_ID');}

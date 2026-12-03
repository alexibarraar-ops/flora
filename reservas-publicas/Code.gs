/** Entrada pública aislada. NO copiar dentro de apps-script privado.
 * Usa el formulario existente como buzón. No lee ni escribe FLORA_OS_DB.
 * Configuración: propiedad FORM_ID del formulario existente.
 */
function doGet(){
 return HtmlService.createHtmlOutputFromFile('Reserva').setTitle('Reservá tu momento · flora.');
}
function recibirReserva(m){
 if(!m||typeof m!=='object')throw Error('Revisá los datos de tu solicitud.');
 var nombre=String(m.nombre||'').trim(),raw=String(m.whatsapp||'').trim(),tel=raw.replace(/\D/g,''),servicio=String(m.servicio||''),fecha=String(m.fecha||''),hora=String(m.hora||'');
 var servicios=['Tarot','Terapia floral con gotero','Terapia floral sin gotero','Revolución solar'];
 if(nombre.length<2||nombre.length>120||/^[=+@-]/.test(nombre)||!/^[+0-9 ()-]{7,25}$/.test(raw)||tel.length<7||tel.length>15||servicios.indexOf(servicio)<0||!/^\d{4}-\d{2}-\d{2}$/.test(fecha)||hora&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)||m.website)throw Error('Revisá los datos de tu solicitud.');
 var d=new Date(fecha+'T12:00:00Z');if(isNaN(d.getTime())||d.toISOString().slice(0,10)!==fecha||fecha<Utilities.formatDate(new Date(),'America/Argentina/Buenos_Aires','yyyy-MM-dd'))throw Error('Elegí una fecha válida.');
 var lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('Hay muchas solicitudes. Intentá nuevamente.');
 try{
 var p=PropertiesService.getScriptProperties(),id=p.getProperty('FORM_ID');if(!id)throw Error('Las reservas todavía no están habilitadas.');
 var cache=CacheService.getScriptCache(),key='r:'+Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,[nombre,tel,servicio,fecha,hora].join('|')));
 if(cache.get(key))return {ok:true};
 var bucket='lim:'+Utilities.formatDate(new Date(),'UTC','yyyyMMddHHmm'),n=Number(cache.get(bucket)||0);if(n>=20)throw Error('Hay muchas solicitudes. Intentá nuevamente.');
 var f=FormApp.openById(id),items=f.getItems(),titles=['Nombre y apellido','WhatsApp con código de país','Servicio','Fecha de preferencia (DD/MM/AAAA)','Horario de preferencia (HH:MM, opcional)','Acepto recibir novedades y promociones de Flora'];
 var q=titles.map(function(t){var a=items.filter(function(i){return i.getTitle()===t;});if(a.length!==1)throw Error('El formulario requiere revisión.');return a[0];});
 var r=f.createResponse().withItemResponse(q[0].asTextItem().createResponse(nombre)).withItemResponse(q[1].asTextItem().createResponse(tel)).withItemResponse(q[2].asMultipleChoiceItem().createResponse(servicio)).withItemResponse(q[3].asTextItem().createResponse(fecha.split('-').reverse().join('/')));
 if(hora)r.withItemResponse(q[4].asTextItem().createResponse(hora));
 if(m.consentimiento===true)r.withItemResponse(q[5].asCheckboxItem().createResponse(['Sí, acepto']));
 var saved=r.submit();if(!saved.getId())throw Error('No se pudo verificar la recepción.');
 cache.put(key,'1',600);cache.put(bucket,String(n+1),120);return {ok:true};
 }finally{lock.releaseLock();}
}

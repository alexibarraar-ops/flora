/** Reservas públicas mediante Google Forms. El público no ejecuta el Apps Script privado.
 * El propietario instala un disparador de formulario en este mismo proyecto.
 */
var FLORA_RESERVAS_DB='1jQh9xCfzg8UV4czSg0d93jmrQAZDRKt0xFWig8zFM9E';
var FLORA_RESERVAS_TITULO='Flora · Reservá tu momento';
var FLORA_RESERVAS_SERVICIOS=['Tarot','Terapia floral con gotero','Terapia floral sin gotero','Revolución solar'];
var FLORA_RESERVAS_CAMPOS=['Nombre y apellido','WhatsApp con código de país','Servicio','Fecha de preferencia (DD/MM/AAAA)','Horario de preferencia (HH:MM, opcional)','Acepto recibir novedades y promociones de Flora'];
function FLORA_reservasEstado(){
 FLORA_productosPrivadosLibro_();
 var p=PropertiesService.getScriptProperties();
 return {url:p.getProperty('FLORA_RESERVAS_URL')||'',landing:p.getProperty('FLORA_RESERVAS_LANDING')||'',configurado:!!p.getProperty('FLORA_RESERVAS_URL')};
}
function FLORA_reservasConfigurar(){
 var libro=FLORA_productosPrivadosLibro_();if(libro.getId()!==FLORA_RESERVAS_DB)throw new Error('Base de Flora incorrecta');
 var lock=LockService.getScriptLock();if(!lock.tryLock(30000))throw new Error('Sistema ocupado');
 try{
 var p=PropertiesService.getScriptProperties(),id=p.getProperty('FLORA_RESERVAS_FORM'),f;var email=Session.getEffectiveUser().getEmail(),owner=p.getProperty('FLORA_RESERVAS_AVISO');if(owner&&owner!==email)throw new Error('El formulario ya está administrado por otra cuenta de Google');
 if(id)f=FormApp.openById(id);else{f=FormApp.create(FLORA_RESERVAS_TITULO);p.setProperty('FLORA_RESERVAS_FORM',f.getId());f.setAcceptingResponses(false);}
 var campos=FLORA_RESERVAS_CAMPOS;
 f.setTitle(FLORA_RESERVAS_TITULO).setDescription('Un espacio para vos. Elegí tu sesión y una fecha de preferencia. Lucy te contactará por WhatsApp para confirmar el horario. Los datos se usarán para gestionar la solicitud; recibir promociones es opcional. No incluyas información de salud.').setConfirmationMessage('¡Gracias por elegir Flora! 🌷 Recibimos tu solicitud. Lucy te contactará para confirmar disponibilidad y coordinar tu sesión. Todavía no es un turno confirmado.').setCollectEmail(false).setLimitOneResponsePerUser(false).setAllowResponseEdits(false).setPublishingSummary(false).setShowLinkToRespondAgain(false);
 var items=f.getItems();
 function campo(i,crear){var a=items.filter(function(x){return x.getTitle()===campos[i];});if(a.length>1)throw new Error('Preguntas duplicadas en formulario');if(a.length)return a[0];var nuevo=crear();nuevo.setTitle(campos[i]);return f.getItemById(nuevo.getId());}
 var nombre=campo(0,function(){return f.addTextItem();}).asTextItem();nombre.setRequired(true).setValidation(FormApp.createTextValidation().requireTextLengthGreaterThanOrEqualTo(2).build());
 var tel=campo(1,function(){return f.addTextItem();}).asTextItem();tel.setRequired(true).setHelpText('Ejemplo: +54 9 11 1234 5678').setValidation(FormApp.createTextValidation().requireTextMatchesPattern('^[+0-9 ()-]{7,25}$').build());
 campo(2,function(){return f.addMultipleChoiceItem();}).asMultipleChoiceItem().setChoiceValues(FLORA_RESERVAS_SERVICIOS).setRequired(true);
 campo(3,function(){return f.addTextItem();}).asTextItem().setRequired(true).setHelpText('Ejemplo: 20/12/2026. El día es una preferencia, no una confirmación.').setValidation(FormApp.createTextValidation().requireTextMatchesPattern('^(0[1-9]|[12][0-9]|3[01])/(0[1-9]|1[0-2])/[0-9]{4}$').build());
 campo(4,function(){return f.addTextItem();}).asTextItem().setRequired(false).setHelpText('Ejemplo: 15:30. Si no tenés preferencia, dejalo vacío.').setValidation(FormApp.createTextValidation().requireTextMatchesPattern('^([01][0-9]|2[0-3]):[0-5][0-9]$').build());
 campo(5,function(){return f.addCheckboxItem();}).asCheckboxItem().setChoiceValues(['Sí, acepto']).setRequired(false);
 var trigger=ScriptApp.getProjectTriggers().filter(function(t){return t.getHandlerFunction()==='FLORA_reservasEvento_'&&t.getTriggerSourceId()===f.getId();});
 if(!trigger.length)ScriptApp.newTrigger('FLORA_reservasEvento_').forForm(f).onFormSubmit().create();
 p.setProperty('FLORA_RESERVAS_AVISO',email||'');
 if(typeof f.setPublished==='function')f.setPublished(true);
 f.setAcceptingResponses(true);p.setProperty('FLORA_RESERVAS_URL',f.getPublishedUrl());return FLORA_reservasEstado();
 }finally{lock.releaseLock();}
}
function FLORA_reservasEvento_(e){
 var p=PropertiesService.getScriptProperties();if(!e||!e.source||e.source.getId()!==p.getProperty('FLORA_RESERVAS_FORM')||!e.response)throw new Error('Evento inválido');
 try{var r=FLORA_reservasImportar_(e.response);if(r.nueva)FLORA_reservasAviso_('Nueva solicitud de sesión','Hay una solicitud pendiente en Mi agenda. Revisá los datos y confirmá el horario con el cliente.');}
 catch(err){FLORA_reservasAviso_('Solicitud para revisar','Una respuesta quedó guardada en Google Forms y no se pudo importar. Abrí Mis reservas y revisá las respuestas.');throw err;}
}
function FLORA_reservasAviso_(asunto,body){try{var p=PropertiesService.getScriptProperties(),email=p.getProperty('FLORA_RESERVAS_DESTINO')||p.getProperty('FLORA_RESERVAS_AVISO');if(email)MailApp.sendEmail(email,'Flora · '+asunto,body);}catch(e){console.error('Aviso no enviado');}}
function FLORA_reservasSincronizar(){
 FLORA_productosPrivadosLibro_();var id=PropertiesService.getScriptProperties().getProperty('FLORA_RESERVAS_FORM');if(!id)throw new Error('Configurá primero el formulario');
 var f=FormApp.openById(id),nuevas=0,existentes=0,errores=0;f.getResponses().forEach(function(r){try{if(FLORA_reservasImportar_(r).nueva)nuevas++;else existentes++;}catch(e){errores++;}});
 return {nuevas:nuevas,existentes:existentes,errores:errores,editor:f.getEditUrl()};
}
function FLORA_reservasDatos_(res){
 var datos={};res.getItemResponses().forEach(function(x){datos[x.getItem().getTitle()]=x.getResponse();});
 var c=FLORA_RESERVAS_CAMPOS,nombre=FLORA_crmTexto_(datos[c[0]],120),tel=FLORA_crmTelefono_(datos[c[1]]),servicio=String(datos[c[2]]||''),d=String(datos[c[3]]||'').match(/^(\d{2})\/(\d{2})\/(\d{4})$/),hora=String(datos[c[4]]||'');
 if(!nombre||tel.length<7||tel.length>15||FLORA_RESERVAS_SERVICIOS.indexOf(servicio)<0||!d||hora&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora))throw new Error('Respuesta inválida');
 var fecha=FLORA_finFecha_(d[3]+'-'+d[2]+'-'+d[1]);
 return {nombre:nombre,tel:tel,servicio:servicio,fecha:fecha,hora:hora,cons:Array.isArray(datos[c[5]])&&datos[c[5]].indexOf('Sí, acepto')>=0};
}
function FLORA_reservasImportar_(res){
 var req='FORM-'+String(res.getId()||'');if(req.length<12||req.length>250)throw new Error('ID de formulario inválido');
 var lock=LockService.getScriptLock();if(!lock.tryLock(30000))throw new Error('Sistema ocupado');
 try{
 var b=SpreadsheetApp.openById(FLORA_RESERVAS_DB);if(b.getName()!=='FLORA_OS_DB')throw new Error('Base incorrecta');
 var a=b.getSheetByName('AGENDA'),h=b.getSheetByName('CLIENTES');FLORA_ventasValidarEncabezados_(a,FLORA_AGENDA_HEADERS,'AGENDA');FLORA_ventasValidarEncabezados_(h,FLORA_CRM_HEADERS,'CLIENTES');
 if(FLORA_saldoFilas_(a,12).some(function(r){return String(r[9])===req;}))return {nueva:false};
 var d=FLORA_reservasDatos_(res),filas=FLORA_saldoFilas_(h,9),matches=filas.filter(function(r){return r[0]&&FLORA_crmTelefono_(r[2])===d.tel;}),id='',nombre=d.nombre,nota='Solicitud web · WhatsApp: '+d.tel;
 if(matches.length===1&&FLORA_crmNormal_(matches[0][1])===FLORA_crmNormal_(d.nombre)){id=String(matches[0][0]);nombre=String(matches[0][1]);}
 else if(matches.length){nota+=' · Revisar identidad antes de vincular al CRM';}
 else{
 id='FLC-'+Utilities.getUuid();var pos=h.getLastRow()+1;h.getRange(pos,3).setNumberFormat('@');h.getRange(pos,1,1,9).setValues([[id,d.nombre,d.tel,'',FLORA_finFechaDisplay_(new Date()),d.cons?'SI':'NO',d.cons?FLORA_finFechaDisplay_(new Date()):'','','']]);SpreadsheetApp.flush();
 }
 if(d.cons&&matches.length)nota+=' · Marcó interés en novedades; revisar consentimiento en ficha';
 if(d.fecha<Utilities.formatDate(new Date(),'America/Argentina/Buenos_Aires','yyyy-MM-dd'))nota+=' · Fecha solicitada anterior a hoy';
 var agid='FAG-'+Utilities.getUuid();a.appendRow([agid,d.fecha,d.hora,id,nombre,d.servicio,0,'SOLICITUD',nota,req,new Date(),'FORMULARIO_PUBLICO']);SpreadsheetApp.flush();
 if(!FLORA_saldoFilas_(a,12).some(function(r){return r[0]===agid&&String(r[9])===req;}))throw new Error('No se verificó la solicitud');
 return {nueva:true};
 }finally{lock.releaseLock();}
}

/** Public landing metadata: only the responder URL and question identifiers; no customer data. */
function FLORA_reservasDatosPublicos(){
 FLORA_productosPrivadosLibro_();
 var p=PropertiesService.getScriptProperties(),id=p.getProperty('FLORA_RESERVAS_FORM');
 if(!id)throw new Error('Configurá primero las reservas');
 var f=FormApp.openById(id);
 var items=FLORA_RESERVAS_CAMPOS.map(function(t){var a=f.getItems().filter(function(x){return x.getTitle()===t;});if(a.length!==1)throw new Error('Revisá las preguntas del formulario');return a[0];});
 var respuesta=f.createResponse();
 respuesta.withItemResponse(items[0].asTextItem().createResponse('FLORA_NOMBRE'));
 respuesta.withItemResponse(items[1].asTextItem().createResponse('5491111111111'));
 respuesta.withItemResponse(items[2].asMultipleChoiceItem().createResponse('Tarot'));
 respuesta.withItemResponse(items[3].asTextItem().createResponse('20/12/2026'));
 respuesta.withItemResponse(items[4].asTextItem().createResponse('15:30'));
 respuesta.withItemResponse(items[5].asCheckboxItem().createResponse(['Sí, acepto']));
 return {url:f.getPublishedUrl(),prefill:respuesta.toPrefilledUrl()};
}

/** FormResponse.submit() does not fire installable form-submit triggers.
 * Poll the same existing form using a time-driven trigger owned by its administrator.
 * Store a cursor so routine polling does not repeatedly read the entire form history.
 */
function FLORA_reservasActivarImportacion(){
 FLORA_productosPrivadosLibro_();
 var p=PropertiesService.getScriptProperties(),id=p.getProperty('FLORA_RESERVAS_FORM');
 if(!id)throw Error('Configurá primero el formulario existente');
 var owner=p.getProperty('FLORA_RESERVAS_AVISO'),email=Session.getEffectiveUser().getEmail();
 if(!email||owner!==email)throw Error('Activá la importación desde la cuenta que administra el formulario');
 FormApp.openById(id);
 var t=ScriptApp.getProjectTriggers().filter(function(t){return t.getHandlerFunction()==='FLORA_reservasImportacionProgramada_';});
 if(!t.length)ScriptApp.newTrigger('FLORA_reservasImportacionProgramada_').timeBased().everyMinutes(1).create();
 return {activo:true};
}
function FLORA_reservasImportacionProgramada_(){
 var p=PropertiesService.getScriptProperties(),id=p.getProperty('FLORA_RESERVAS_FORM');
 if(!id)return;
 var owner=p.getProperty('FLORA_RESERVAS_AVISO');
 if(!owner||Session.getEffectiveUser().getEmail()!==owner)throw Error('Cuenta de importación no autorizada');
 var f=FormApp.openById(id),now=Date.now(),cursor=Number(p.getProperty('FLORA_RESERVAS_CURSOR')||0),start=cursor?Math.max(0,cursor-300000):0;
 var responses=cursor?f.getResponses(new Date(start)):f.getResponses(),nuevas=0,errores=0;
 responses.forEach(function(r){try{if(FLORA_reservasImportar_(r).nueva)nuevas++;}catch(e){errores++;console.error('Respuesta de reservas pendiente de revisión');}});
 if(!errores)p.setProperty('FLORA_RESERVAS_CURSOR',String(now));
 if(nuevas)FLORA_reservasAviso_('Nuevas solicitudes de sesión','Hay '+nuevas+' solicitudes nuevas en Mi agenda. Revisá los datos y confirmá los horarios.');
 if(errores){
 var last=Number(p.getProperty('FLORA_RESERVAS_ERROR_AVISO')||0);
 if(now-last>3600000){p.setProperty('FLORA_RESERVAS_ERROR_AVISO',String(now));FLORA_reservasAviso_('Solicitudes para revisar','Hay respuestas guardadas que no pudieron importarse. Revisá Mis reservas.');}
 }
}

function FLORA_reservasConfiguracionTecnica(){FLORA_productosPrivadosLibro_();var p=PropertiesService.getScriptProperties(),id=p.getProperty('FLORA_RESERVAS_FORM');if(!id||Session.getEffectiveUser().getEmail()!==p.getProperty('FLORA_RESERVAS_AVISO'))throw Error('Solo la cuenta administradora del formulario puede consultar esta configuración');FormApp.openById(id);return {formId:id};}

/** El destinatario de los avisos es independiente del propietario del disparador. */
function FLORA_reservasPanelAdmin(){FLORA_productosPrivadosLibro_();var p=PropertiesService.getScriptProperties(),admin=Session.getEffectiveUser().getEmail()===p.getProperty('FLORA_RESERVAS_AVISO');return {administrador:admin,correo:admin?(p.getProperty('FLORA_RESERVAS_DESTINO')||p.getProperty('FLORA_RESERVAS_AVISO')):''};}
function FLORA_reservasGuardarCorreo(correo){if(!FLORA_reservasPanelAdmin().administrador)throw Error('Solo el administrador puede configurar avisos');correo=String(correo||'').trim();if(correo.length>150||!/^\S+@\S+\.\S+$/.test(correo)||/[,;\r\n]/.test(correo))throw Error('Ingresá un correo válido');PropertiesService.getScriptProperties().setProperty('FLORA_RESERVAS_DESTINO',correo);return {ok:true};}

function FLORA_ventasValidarAcceso_() { FLORA_productosPrivadosLibro_(); }

/** Ventas comerciales de Flora. No consulta recetas ni registra stock. */
var FLORA_VENTAS_HEADERS = ['VENTA_ID','FECHA','CANAL','PRODUCTO_ID','CANTIDAD','IMPORTE','REQUEST_ID','OBSERVACIONES','PRECIO_UNITARIO','MEDIO_PAGO','CLIENTE_NOMBRE','DESCUENTO_TIPO','DESCUENTO_IMPORTE','CUENTA'];
var FLORA_PRODUCTOS_COMERCIALES_HEADERS = ['PRODUCTO_ID','NOMBRE','TIPO','VARIANTE','UNIDAD_VENTA','ACTIVO','OBSERVACIONES','PRECIO','VENTA_ACTIVA'];
var FLORA_VENTAS_CANALES = ['Directa','WhatsApp','Revendedor','Otro'];
var FLORA_VENTAS_MEDIOS = ['Efectivo','Transferencia','Débito','Crédito','Mercado Pago','Otro'];
var FLORA_VENTAS_CUENTAS = ['Efectivo','Mercado Pago','Banco','Otra cuenta'];

function FLORA_ventasHoja_() {
  var h = FLORA_productosPrivadosLibro_().getSheetByName('VENTAS');
  if (!h) throw new Error('Falta la hoja VENTAS');
  FLORA_ventasValidarEncabezados_(h, FLORA_VENTAS_HEADERS, 'VENTAS');
  return h;
}
function FLORA_ventasValidarEncabezados_(hoja, esperados, nombre) {
  var actual = hoja.getRange(1,1,1,esperados.length).getValues()[0];
  for (var i=0; i<esperados.length; i++) if (String(actual[i] || '') !== esperados[i]) throw new Error('Encabezados incompatibles en ' + nombre + ' (columna ' + (i+1) + ')');
}
function FLORA_ventasPrecio_(valor) {
  if (typeof valor === 'number') return valor;
  var s = String(valor == null ? '' : valor).trim().replace(/[$\s]/g,'');
  if (s.indexOf(',') >= 0) s = s.replace(/\./g,'').replace(',','.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g,'');
  return Number(s);
}
/** Catálogo comercial independiente del estado de recetas. */
function FLORA_ventasProductos_() {
  var h = FLORA_productosPrivadosLibro_().getSheetByName('PRODUCTOS');
  if (!h) throw new Error('Falta la hoja PRODUCTOS');
  FLORA_ventasValidarEncabezados_(h, FLORA_PRODUCTOS_COMERCIALES_HEADERS, 'PRODUCTOS');
  var n = h.getLastRow(); if (n < 2) return [];
  return h.getRange(2,1,n-1,9).getValues().filter(function(r) { return r[0] && String(r[8] || '').trim().toUpperCase() === 'SI'; })
    .map(function(r) { return {id:String(r[0]),nombre:String(r[1]),tipo:String(r[2]),unidad:String(r[4]||'unidad'),precio:FLORA_ventasPrecio_(r[7])}; })
    .filter(function(p) { return Number.isFinite(p.precio) && p.precio>0 && p.precio<=999999999; });
}
function FLORA_ventasFechaDisplay_(v) { return Object.prototype.toString.call(v)==='[object Date]' ? Utilities.formatDate(v,'America/Argentina/Buenos_Aires','yyyy-MM-dd') : String(v||''); }
function FLORA_ventasMoneda_(n) { return Math.round((Number(n)+Number.EPSILON)*100)/100; }
function FLORA_ventasListar() {
  var h=FLORA_ventasHoja_(), n=h.getLastRow(), productos=FLORA_ventasProductos_(), nombres={};
  var ph=FLORA_productosPrivadosLibro_().getSheetByName('PRODUCTOS'), pn=ph.getLastRow();
  if(pn>1) ph.getRange(2,1,pn-1,2).getValues().forEach(function(r){if(r[0])nombres[String(r[0])]=String(r[1]||r[0]);});
  if(n<2)return {productos:productos,ventas:[]};
  var filas=h.getRange(2,1,n-1,14).getValues().filter(function(r){return r[0];}), grupos={}, orden=[];
  filas.forEach(function(r){var k=String(r[6]||r[0]);if(!grupos[k]){grupos[k]={id:String(r[0]),fecha:FLORA_ventasFechaDisplay_(r[1]),canal:String(r[2]||''),medioPago:String(r[9]||''),cuenta:String(r[13]||''),cliente:String(r[10]||''),items:[],subtotal:0,descuento:0,total:0,descuentoTipo:String(r[11]||'NINGUNO'),requestId:String(r[6]||'')};orden.push(k);}var g=grupos[k],q=Number(r[4]||0),p=Number(r[8]||0);g.items.push({producto:nombres[String(r[3])]||String(r[3]),productoId:String(r[3]),cantidad:q,precio:p,importe:Number(r[5]||0)});g.subtotal+=p*q;g.descuento+=Number(r[12]||0);g.total+=Number(r[5]||0);});
  return {productos:productos,ventas:orden.map(function(k){var g=grupos[k];g.subtotal=FLORA_ventasMoneda_(g.subtotal);g.descuento=FLORA_ventasMoneda_(g.descuento);g.total=FLORA_ventasMoneda_(g.total);return g;}).reverse()};
}
function FLORA_ventasPreparar_(m, productos) {
  if(!m||!Array.isArray(m.items)||m.items.length<1||m.items.length>30)throw new Error('Agregá entre 1 y 30 artículos');
  var canal=String(m.canal||''),medio=String(m.medioPago||''),cuenta=String(m.cuenta||''),cliente=String(m.cliente||'').trim();
  if(FLORA_VENTAS_CANALES.indexOf(canal)<0)throw new Error('Elegí un canal válido');if(FLORA_VENTAS_MEDIOS.indexOf(medio)<0)throw new Error('Elegí un medio de pago válido');if(FLORA_VENTAS_CUENTAS.indexOf(cuenta)<0)throw new Error('Elegí la cuenta donde se recibió el pago');if(cliente.length>120)throw new Error('El nombre del cliente es demasiado largo');
  var requestId=String(m.requestId||'');if(!/^[A-Za-z0-9_-]{12,100}$/.test(requestId))throw new Error('Identificador de venta inválido');
  var catalogo={};productos.forEach(function(p){catalogo[p.id]=p;});var cantidades={},secuencia=[];
  m.items.forEach(function(item){var id=String(item&&item.productoId||''),q=Number(item&&item.cantidad);if(!id||!Number.isInteger(q)||q<1||q>10000)throw new Error('Cada artículo requiere una cantidad entera mayor que cero');if(!catalogo[id])throw new Error('El artículo no está habilitado para la venta o no tiene precio cargado');if(!Object.prototype.hasOwnProperty.call(cantidades,id)){cantidades[id]=0;secuencia.push(id);}cantidades[id]+=q;if(cantidades[id]>10000)throw new Error('La cantidad total por artículo no puede superar 10.000');});
  var tipo=String(m.descuentoTipo||'NINGUNO'),valor=Number(m.descuentoValor||0);if(!Number.isFinite(valor)||valor<0)throw new Error('Descuento inválido');if(['NINGUNO','PESOS','PORCENTAJE'].indexOf(tipo)<0)throw new Error('Tipo de descuento inválido');if(tipo==='NINGUNO'&&valor!==0)throw new Error('El descuento debe ser cero si está desactivado');if(tipo==='PORCENTAJE'&&valor>100)throw new Error('El descuento porcentual no puede superar el 100%');if(valor>999999999||Math.round(valor*100)!==valor*100)throw new Error('El descuento debe expresarse con hasta dos decimales');
  var lineas=secuencia.map(function(id){var p=catalogo[id],q=cantidades[id],unit=Math.round(p.precio*100);if(!Number.isSafeInteger(unit)||unit<1)throw new Error('Precio inválido para '+p.nombre);return{id:id,nombre:p.nombre,tipo:p.tipo,cantidad:q,precioCents:unit,brutoCents:unit*q};});
  var subtotal=lineas.reduce(function(a,l){return a+l.brutoCents;},0);if(!Number.isSafeInteger(subtotal)||subtotal>99999999900)throw new Error('El total de la venta supera el límite permitido');
  var descuento=tipo==='NINGUNO'?0:(tipo==='PORCENTAJE'?Math.round(subtotal*valor/100):Math.round(valor*100));if(descuento>subtotal)throw new Error('El descuento no puede superar el subtotal');
  var repartido=0;lineas.forEach(function(l){var x=subtotal?descuento*l.brutoCents/subtotal:0;l.descuentoCents=Math.floor(x);l.resto=x-l.descuentoCents;repartido+=l.descuentoCents;});var centavos=descuento-repartido,prioridad=lineas.slice().sort(function(a,b){return b.resto-a.resto||a.id.localeCompare(b.id);});for(var i=0;i<centavos;i++)prioridad[i%prioridad.length].descuentoCents++;lineas.forEach(function(l){l.importeCents=l.brutoCents-l.descuentoCents;delete l.resto;});
  return {requestId:requestId,canal:canal,medioPago:medio,cuenta:cuenta,cliente:cliente,descuentoTipo:tipo,descuentoValor:valor,subtotalCents:subtotal,descuentoCents:descuento,totalCents:subtotal-descuento,lineas:lineas};
}
function FLORA_ventasFilaEsperada_(id,fecha,venta,linea){return[id,fecha,venta.canal,linea.id,linea.cantidad,linea.importeCents/100,venta.requestId,'Venta desde Flora OS',linea.precioCents/100,venta.medioPago,venta.cliente,venta.descuentoTipo,linea.descuentoCents/100,venta.cuenta];}
function FLORA_ventasVerificarReintento_(filas,venta,fecha){
  if(filas.length!==venta.lineas.length)throw new Error('El reintento no coincide con la venta guardada o el detalle quedó incompleto. Solicitud: '+venta.requestId);var mapa={};filas.forEach(function(r){var id=String(r[3]);if(mapa[id])throw new Error('La venta contiene líneas duplicadas');mapa[id]=r;});if(Object.keys(mapa).length!==venta.lineas.length)throw new Error('El identificador ya fue usado por otra venta');var ids={};venta.lineas.forEach(function(l){ids[l.id]=true;});if(Object.keys(mapa).some(function(id){return!ids[id];}))throw new Error('El identificador ya fue usado por otra venta');
  var ventaId=String(filas[0][0]);if(filas.some(function(r){return String(r[0])!==ventaId||FLORA_ventasFechaDisplay_(r[1])!==fecha;}))throw new Error('La venta existente tiene datos inconsistentes');
  venta.lineas.forEach(function(l){var r=mapa[l.id];if(Number(r[4])!==l.cantidad||String(r[2])!==venta.canal||String(r[9])!==venta.medioPago||String(r[10]||'')!==venta.cliente||String(r[11]||'NINGUNO')!==venta.descuentoTipo||String(r[13]||'')!==venta.cuenta)throw new Error('El identificador ya fue usado con otros datos');l.precioCents=Math.round(Number(r[8])*100);});
  var subtotal=venta.lineas.reduce(function(a,l){return a+l.precioCents*l.cantidad;},0),desc=venta.descuentoTipo==='NINGUNO'?0:(venta.descuentoTipo==='PORCENTAJE'?Math.round(subtotal*venta.descuentoValor/100):Math.round(venta.descuentoValor*100));if(desc>subtotal)throw new Error('El descuento guardado no coincide con la venta existente');var repartido=0;venta.lineas.forEach(function(l){var x=subtotal?desc*l.precioCents*l.cantidad/subtotal:0;l.descuentoCents=Math.floor(x);l.resto=x-l.descuentoCents;repartido+=l.descuentoCents;});var cents=desc-repartido,prioridad=venta.lineas.slice().sort(function(a,b){return b.resto-a.resto||a.id.localeCompare(b.id);});for(var i=0;i<cents;i++)prioridad[i%prioridad.length].descuentoCents++;venta.lineas.forEach(function(l){l.importeCents=l.precioCents*l.cantidad-l.descuentoCents;delete l.resto;var r=mapa[l.id];if(Math.round(Number(r[5])*100)!==l.importeCents||Math.round(Number(r[12])*100)!==l.descuentoCents)throw new Error('El identificador ya fue usado con otros datos');});venta.subtotalCents=subtotal;venta.descuentoCents=desc;venta.totalCents=subtotal-desc;return ventaId;
}
function FLORA_ventasRegistrar(m){
  if(!m||!/^[A-Za-z0-9_-]{12,100}$/.test(String(m.requestId||'')))throw new Error('Identificador de venta inválido');var lock=LockService.getScriptLock();if(!lock.tryLock(30000))throw new Error('Sistema ocupado. Reintentá con el mismo identificador.');
  try{var h=FLORA_ventasHoja_();FLORA_crmVentaColumna_(h);var n=h.getLastRow(),todas=n>1?h.getRange(2,1,n-1,15).getValues():[],requestId=String(m.requestId),existentes=todas.filter(function(r){return String(r[6]||'')===requestId;}),productos=existentes.length?existentes.map(function(r){return{id:String(r[3]),nombre:String(r[3]),unidad:'unidad',precio:Number(r[8])};}):FLORA_ventasProductos_(),venta=FLORA_ventasPreparar_(m,productos),fecha=existentes.length?FLORA_ventasFechaDisplay_(existentes[0][1]):Utilities.formatDate(new Date(),'America/Argentina/Buenos_Aires','yyyy-MM-dd'),ventaId;
    if(existentes.length){if(FLORA_crmNormal_(venta.cliente)!==FLORA_crmNormal_(existentes[0][10]))throw new Error('El nombre no coincide con la venta guardada');venta.cliente=String(existentes[0][10]||'');ventaId=FLORA_ventasVerificarReintento_(existentes,venta,fecha);if(String(existentes[0][14]||'')!==String(m.clienteId||existentes[0][14]||''))throw new Error('El cliente no coincide con la venta guardada');}else{FLORA_stockValidarVenta_(venta.lineas,todas);var contacto=FLORA_crmResolver_(m.clienteId,venta.cliente,m.whatsapp,venta.lineas.some(function(l){return l.tipo==='SERVICIO'||['FL-047','FL-048','FL-049','FL-050'].indexOf(l.id)>=0;}));venta.clienteId=contacto.id;ventaId='FLV-'+Utilities.getUuid();var nuevas=venta.lineas.map(function(l){return FLORA_ventasFilaEsperada_(ventaId,fecha,venta,l).concat([venta.clienteId]);});h.getRange(h.getLastRow()+1,1,nuevas.length,15).setValues(nuevas);SpreadsheetApp.flush();var guardadas=h.getRange(h.getLastRow()-nuevas.length+1,1,nuevas.length,15).getValues();if(guardadas.length!==nuevas.length||guardadas.some(function(r,i){return String(r[6])!==requestId||String(r[0])!==ventaId||Math.round(Number(r[5])*100)!==venta.lineas[i].importeCents||String(r[14]||'')!==venta.clienteId;}))throw new Error('No se pudo verificar el detalle de la venta. Reintentá con el mismo identificador.');}
    var fin=FLORA_finRegistrarVenta_({fecha:fecha,ventaId:ventaId,requestId:requestId,importe:venta.totalCents/100,cuenta:venta.cuenta,medioPago:venta.medioPago,descuentoTipo:venta.descuentoTipo,descuento:venta.descuentoCents/100,cantidadArticulos:venta.lineas.length});return{registrada:true,duplicada:existentes.length>0,id:ventaId,requestId:requestId,subtotal:venta.subtotalCents/100,descuento:venta.descuentoCents/100,importe:venta.totalCents/100,lineas:venta.lineas.length,finanzas:fin};
  }finally{lock.releaseLock();}
}
/** Inserta el ingreso único de una venta; la función llamadora ya posee el bloqueo. */
function FLORA_finRegistrarVenta_(venta){
  var fecha=FLORA_finFecha_(venta.fecha),importe=Number(venta.importe),requestId=String(venta.requestId||''),ventaId=String(venta.ventaId||'');if(!/^[A-Za-z0-9_-]{12,100}$/.test(requestId))throw new Error('Identificador financiero inválido');if(!/^FLV-[a-f0-9-]{36}$/.test(ventaId))throw new Error('Referencia de venta inválida');if(!Number.isFinite(importe)||importe<0||Math.round(importe*100)!==importe*100)throw new Error('Importe de venta inválido');if(importe===0)return{registrado:false,sinCobro:true,duplicado:false};
  var detalle=FLORA_finTexto_('Venta Flora '+ventaId+' · '+Number(venta.cantidadArticulos)+' artículos','Detalle',120),cuenta=FLORA_finTexto_(String(venta.cuenta||''),'Cuenta',60),medio=FLORA_finTexto_(String(venta.medioPago||''),'Medio de pago',40),hoja=FLORA_finHoja_(),n=hoja.getLastRow(),rows=n>1?hoja.getRange(2,1,n-1,16).getValues():[],existentes=rows.filter(function(r){return String(r[11])===requestId;});
  if(existentes.length>1)throw new Error('Hay más de un movimiento financiero con este identificador; no se agregó otro');if(existentes.length){var r=existentes[0];if(String(r[2])!=='INGRESO'||String(r[9])!=='VENTA_FLORA'||String(r[10])!==ventaId||FLORA_finFechaDisplay_(r[1])!==fecha||Number(r[5])!==importe||String(r[6])!==cuenta||String(r[7])!==medio)throw new Error('El identificador financiero ya corresponde a otro movimiento');return{registrado:true,duplicado:true,id:String(r[0])};}
  var now=new Date(),marca=Utilities.formatDate(now,'America/Argentina/Buenos_Aires',"yyyy-MM-dd'T'HH:mm:ss"),id='FLF-'+Utilities.getUuid(),correo=Session.getActiveUser().getEmail(),obs=venta.descuento>0?('Descuento '+venta.descuentoTipo+': $'+Number(venta.descuento).toFixed(2)):'';hoja.appendRow([id,fecha,'INGRESO','Otro ingreso',detalle,importe,cuenta,medio,'CONFIRMADO','VENTA_FLORA',ventaId,requestId,marca,correo,obs,fecha.slice(0,7)]);SpreadsheetApp.flush();var ultimo=hoja.getRange(hoja.getLastRow(),1,1,16).getValues()[0];if(String(ultimo[0])!==id||String(ultimo[9])!=='VENTA_FLORA'||String(ultimo[10])!==ventaId||String(ultimo[11])!==requestId)throw new Error('No se pudo verificar el ingreso de la venta');return{registrado:true,duplicado:false,id:id};
}

/** Corrige únicamente la imputación del cobro existente, sin crear movimientos. */
function FLORA_ventasEditarPago(m){
  FLORA_ventasValidarAcceso_();
  if(!m||m.confirmado!==true||!/^FLV-[a-f0-9-]{36}$/.test(String(m.id||'')))throw new Error('Venta inválida');
  var medio=String(m.medioPago||''),cuenta=String(m.cuenta||'');
  if(!((medio==='Efectivo'&&cuenta==='Efectivo')||(medio==='Transferencia'&&['Banco','Mercado Pago'].indexOf(cuenta)>=0)||(medio==='Otro'&&cuenta==='Otra cuenta')))throw new Error('Elegí una forma de pago válida');
  var lock=LockService.getScriptLock();if(!lock.tryLock(30000))throw new Error('Sistema ocupado. Reintentá.');
  try{
    var h=FLORA_ventasHoja_(),f=FLORA_finHoja_(),vs=h.getLastRow()>1?h.getRange(2,1,h.getLastRow()-1,14).getValues():[],fs=f.getLastRow()>1?f.getRange(2,1,f.getLastRow()-1,16).getValues():[];
    var plan=FLORA_ventasPlanPago_(vs,fs,m);
    if(plan.sinCambios)return {guardado:true,sinCambios:true};
    var marca=Utilities.formatDate(new Date(),'America/Argentina/Buenos_Aires','yyyy-MM-dd HH:mm:ss'),usuario=Session.getActiveUser().getEmail();
    var nota=' | Pago corregido '+marca+' por '+usuario+' : '+plan.anteriorMedio+'/'+plan.anteriorCuenta+' → '+medio+'/'+cuenta;
    var cambios=[];
    plan.lineas.forEach(function(x){cambios.push({hoja:h,fila:x.i+2,col:10,antes:x.r[9],despues:medio},{hoja:h,fila:x.i+2,col:14,antes:x.r[13],despues:cuenta},{hoja:h,fila:x.i+2,col:8,antes:x.r[7],despues:String(x.r[7]||'')+nota});});
    if(plan.fin){var x=plan.fin;cambios.push({hoja:f,fila:x.i+2,col:7,antes:x.r[6],despues:cuenta},{hoja:f,fila:x.i+2,col:8,antes:x.r[7],despues:medio},{hoja:f,fila:x.i+2,col:15,antes:x.r[14],despues:String(x.r[14]||'')+nota});}
    var aplicados=[];
    try{
      cambios.forEach(function(c){aplicados.push(c);c.hoja.getRange(c.fila,c.col).setValue(c.despues);});
      SpreadsheetApp.flush();
      if(cambios.some(function(c){return String(c.hoja.getRange(c.fila,c.col).getValue())!==String(c.despues);}))throw new Error('No se pudo verificar el cambio');
    }catch(e){
      try{aplicados.reverse().forEach(function(c){c.hoja.getRange(c.fila,c.col).setValue(c.antes);});SpreadsheetApp.flush();if(aplicados.some(function(c){return String(c.hoja.getRange(c.fila,c.col).getValue())!==String(c.antes);}))throw new Error('Reversión no verificada');}
      catch(rev){throw new Error('No se pudo verificar la reversión. Revisar venta '+m.id+' antes de reintentar.');}
      throw new Error('No se guardó el cambio; se restauraron los datos. '+e.message);
    }
    return {guardado:true,id:m.id,medioPago:medio,cuenta:cuenta};
  }finally{lock.releaseLock();}
}
function FLORA_ventasPlanPago_(vs,fs,m){
  var lineas=vs.map(function(r,i){return {r:r,i:i};}).filter(function(x){return String(x.r[0])===m.id;});
  if(!lineas.length)throw new Error('Venta inexistente');
  var primero=lineas[0].r,req=String(primero[6]||''),fecha=FLORA_ventasFechaDisplay_(primero[1]),oldMedio=String(primero[9]),oldCuenta=String(primero[13]);
  if(!req||lineas.some(function(x){return String(x.r[6])!==req||FLORA_ventasFechaDisplay_(x.r[1])!==fecha||String(x.r[9])!==oldMedio||String(x.r[13])!==oldCuenta;}))throw new Error('Detalle inconsistente; requiere revisión');
  if(vs.some(function(r){return String(r[6])===req&&String(r[0])!==m.id;}))throw new Error('Identificador de venta repetido');
  var total=0;lineas.forEach(function(x){var n=Number(x.r[5]);if(!Number.isFinite(n)||n<0)throw new Error('Importe inválido');total+=Math.round(n*100);});
  var matches=fs.map(function(r,i){return {r:r,i:i};}).filter(function(x){return String(x.r[10])===m.id||String(x.r[11])===req;});
  if(matches.length!==(total>0?1:0))throw new Error('No hay un único cobro asociado; requiere revisión');
  var fin=matches[0]||null;
  if(fin){var r=fin.r;if(r[2]!=='INGRESO'||r[8]!=='CONFIRMADO'||r[9]!=='VENTA_FLORA'||String(r[10])!==m.id||String(r[11])!==req||FLORA_finFechaDisplay_(r[1])!==fecha||Math.round(Number(r[5])*100)!==total||String(r[6])!==oldCuenta||String(r[7])!==oldMedio)throw new Error('El cobro no coincide con la venta; requiere revisión');}
  var sinCambios=oldMedio===m.medioPago&&oldCuenta===m.cuenta;
  if(!sinCambios&&(oldMedio!==m.anteriorMedio||oldCuenta!==m.anteriorCuenta))throw new Error('La venta cambió. Actualizá el listado.');
  return {lineas:lineas,fin:fin,anteriorMedio:oldMedio,anteriorCuenta:oldCuenta,sinCambios:sinCambios};
}

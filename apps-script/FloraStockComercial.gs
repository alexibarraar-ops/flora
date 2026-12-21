/** Stock comercial independiente de lotes, recetas e insumos. Las ventas son la fuente de salidas. */
var FLORA_STOCK_HEADERS=['REQUEST_ID','FECHA','PRODUCTO_ID','TIPO','CANTIDAD','VENTAS_BASE','NOTA','USUARIO'];
function FLORA_comercialHoja_(){var h=FLORA_productosPrivadosLibro_().getSheetByName('PRODUCTOS');FLORA_ventasValidarEncabezados_(h,FLORA_PRODUCTOS_COMERCIALES_HEADERS,'PRODUCTOS');return h;}
function FLORA_comercialFilas_(h,n){return h&&h.getLastRow()>1?h.getRange(2,1,h.getLastRow()-1,n).getValues():[];}
function FLORA_stockHoja_(crear){var b=FLORA_productosPrivadosLibro_(),h=b.getSheetByName('STOCK_TERMINADOS');if(!h&&crear){h=b.insertSheet('STOCK_TERMINADOS');h.getRange(1,1,1,8).setValues([FLORA_STOCK_HEADERS]);h.setFrozenRows(1);h.getRange('A1:H1').setBackground('#527359').setFontColor('#ffffff').setFontWeight('bold');}if(h)FLORA_ventasValidarEncabezados_(h,FLORA_STOCK_HEADERS,'STOCK_TERMINADOS');return h;}
function FLORA_stockCalcular_(movs,ventas){
 var vendidos=Object.create(null),s=Object.create(null);
 ventas.forEach(function(r){if(!r[0])return;var id=String(r[3]),q=Number(r[4]);if(!Number.isSafeInteger(q)||q<=0)throw Error('Cantidad de venta inválida: '+id);vendidos[id]=(vendidos[id]||0)+q;});
 movs.forEach(function(r){if(!r[0])return;var id=String(r[2]),t=String(r[3]),q=Number(r[4]),base=Number(r[5]);if(!Number.isSafeInteger(q)||!Number.isSafeInteger(base)||base<0)throw Error('Movimiento de stock inválido: '+id);if(t==='INICIAL'){if(s[id]||q<0)throw Error('Inventario inicial inválido: '+id);s[id]={saldo:q+base,base:base};}else{if(!s[id]||['INGRESO','AJUSTE'].indexOf(t)<0||(t==='INGRESO'&&q<=0))throw Error('Movimiento inválido: '+id);s[id].saldo+=q;}});
 Object.keys(s).forEach(function(id){s[id].saldo-=vendidos[id]||0;});return {saldos:s,vendidos:vendidos};
}
function FLORA_stockEstado_(ventas){return FLORA_stockCalcular_(FLORA_comercialFilas_(FLORA_stockHoja_(false),8),ventas);}
function FLORA_stockValidarVenta_(lineas,ventas){var s=FLORA_stockEstado_(ventas).saldos;lineas.forEach(function(l){if(s[l.id]&&s[l.id].saldo<l.cantidad)throw Error('Stock insuficiente: '+l.nombre+' (disponible '+s[l.id].saldo+'). Registrá un ingreso o ajuste en Mi stock.');});}
function FLORA_comercialDatos(){
 var l=LockService.getScriptLock();if(!l.tryLock(15000))throw Error('Sistema ocupado. Reintentá.');
 try{var p=FLORA_comercialFilas_(FLORA_comercialHoja_(),9),h=FLORA_stockHoja_(false),mov=FLORA_comercialFilas_(h,8),v=FLORA_comercialFilas_(FLORA_ventasHoja_(),15),st=FLORA_stockCalcular_(mov,v).saldos;
 return {productos:p.filter(function(r){return r[0];}).map(function(r){var id=String(r[0]);return {id:id,nombre:String(r[1]),tipo:String(r[2]),variante:String(r[3]||''),precio:FLORA_ventasPrecio_(r[7])||0,activo:String(r[8]).toUpperCase()==='SI',stock:st[id]?st[id].saldo:null,version:JSON.stringify(r.map(String))};}),movimientos:mov.slice(-100).reverse().map(function(r){return {id:String(r[2]),fecha:FLORA_ventasFechaDisplay_(r[1]),tipo:String(r[3]),cantidad:Number(r[4]),nota:String(r[6]||'')};})};
 }finally{l.releaseLock();}
}
function FLORA_comercialTexto_(v,max){var s=String(v||'').trim();if(s.length>max||/^[=+@-]/.test(s))throw Error('Texto inválido');return s;}
function FLORA_comercialGuardar(m){
 FLORA_productosPrivadosLibro_();if(!m)throw Error('Faltan datos');var nombre=FLORA_comercialTexto_(m.nombre,160),variante=FLORA_comercialTexto_(m.variante,80),tipo=String(m.tipo),precio=Number(m.precio);if(!nombre||['ELABORADO','COMPRADO','SERVICIO'].indexOf(tipo)<0||!Number.isFinite(precio)||precio<=0||precio>999999999||Math.abs(precio*100-Math.round(precio*100))>1e-6||typeof m.activo!=='boolean')throw Error('Revisá nombre, tipo y precio.');
 var l=LockService.getScriptLock();if(!l.tryLock(15000))throw Error('Sistema ocupado.');
 try{var h=FLORA_comercialHoja_(),rs=FLORA_comercialFilas_(h,9),i=rs.findIndex(function(r){return String(r[0])===String(m.id||'');}),id=String(m.id||''),normal=function(x){return String(x||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');};
 if(id&&i<0)throw Error('Artículo inexistente');if(rs.some(function(r){return r[0]&&String(r[0])!==id&&normal(r[1])===normal(nombre)&&normal(r[3])===normal(variante);}))throw Error('Ya existe un artículo con ese nombre y variante.');
 if(id){var r=rs[i];if(JSON.stringify(r.map(String))!==m.version)throw Error('El artículo cambió. Actualizá la lista.');if(String(r[2])!==tipo)throw Error('No se cambia el tipo de un artículo existente; creá otro si corresponde.');r[1]=nombre;r[3]=variante;r[7]=precio;r[8]=m.activo?'SI':'NO';h.getRange(i+2,1,1,9).setValues([r]);}
 else{id='FL-'+Utilities.getUuid();h.appendRow([id,nombre,tipo,variante,tipo==='SERVICIO'?'sesión':'unidad','NO','Alta comercial · receta sin validar',precio,m.activo?'SI':'NO']);}
 SpreadsheetApp.flush();return {id:id};
 }finally{l.releaseLock();}
}
function FLORA_stockRegistrar(m){
 FLORA_productosPrivadosLibro_();if(!m||!/^[A-Za-z0-9_-]{12,100}$/.test(String(m.requestId||'')))throw Error('Solicitud inválida');var id=String(m.id||''),tipo=String(m.tipo||''),q=Number(m.cantidad),nota=FLORA_comercialTexto_(m.nota,300);
 if(['INICIAL','INGRESO','AJUSTE'].indexOf(tipo)<0||!Number.isSafeInteger(q)||q<0||q>1000000||(tipo==='INGRESO'&&q===0)||(tipo==='AJUSTE'&&!nota))throw Error('Revisá cantidad y motivo.');
 var l=LockService.getScriptLock();if(!l.tryLock(15000))throw Error('Sistema ocupado.');
 try{var p=FLORA_comercialFilas_(FLORA_comercialHoja_(),9).find(function(r){return String(r[0])===id;});if(!p||p[2]==='SERVICIO')throw Error('Artículo sin stock físico');var h=FLORA_stockHoja_(true),mov=FLORA_comercialFilas_(h,8),st=FLORA_stockCalcular_(mov,FLORA_comercialFilas_(FLORA_ventasHoja_(),15)),s=st.saldos[id],prev=mov.find(function(r){return String(r[0])===m.requestId;});
 // El primer ingreso equivale a un inventario físico inicial, incluso para pantallas anteriores.
 // Reconocer el movimiento convertido en un reintento antes de consultar el saldo actual.
 if(prev){var previoTipo=String(prev[3]),mismoTipo=previoTipo===tipo||(previoTipo==='INICIAL'&&tipo==='INGRESO');if(String(prev[2])!==id||!mismoTipo||String(prev[6])!==nota||(Number(prev[4])!==(tipo==='AJUSTE'?q-Number(m.stockAnterior):q)))throw Error('Solicitud ya usada');return {ok:true,duplicado:true};}
 if(tipo==='INGRESO'&&!s)tipo='INICIAL';
 if(tipo==='INICIAL'&&s)throw Error('Ya existe un inventario inicial. Actualizá la lista.');if(tipo!=='INICIAL'&&!s)throw Error('Primero cargá las unidades que tenés en stock.');
 if(s&&tipo==='INGRESO'&&m.stockAnterior===null)throw Error('El stock ya fue iniciado. Actualizá la lista antes de sumar unidades.');
 if(s&&tipo==='AJUSTE'&&Number(m.stockAnterior)!==s.saldo)throw Error('El stock cambió. Actualizá antes de ajustar.');
 h.appendRow([m.requestId,new Date(),id,tipo,tipo==='AJUSTE'?q-s.saldo:q,tipo==='INICIAL'?(st.vendidos[id]||0):0,nota,Session.getActiveUser().getEmail()]);SpreadsheetApp.flush();return {ok:true};
 }finally{l.releaseLock();}
}

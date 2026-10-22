/** El token viaja en el fragmento: no llega a logs HTTP ni a encabezados Referer. */
export function accountLinkPage(nonce: string): string {
  return String.raw`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LectoAventura · Mi cuenta</title>
<style nonce="${nonce}">body{font:18px system-ui;background:#f3efff;color:#302051;margin:0;padding:24px}main{max-width:480px;margin:8vh auto;background:white;border-radius:24px;padding:28px}h1{color:#6843ad}input,button{box-sizing:border-box;width:100%;font:inherit;padding:14px;margin:8px 0;border-radius:12px;border:1px solid #c5b7e5}button{background:#6843ad;color:white;cursor:pointer}button:disabled{opacity:.6}label{display:block}p{line-height:1.5}</style>
<main><h1>LectoAventura</h1><h2 id="title">Acceso a tu cuenta</h2><p id="description"></p><form id="form"><div id="passwords" hidden><label>Nueva contraseña<input id="password" type="password" minlength="10" maxlength="128" autocomplete="new-password"></label><label>Repite la contraseña<input id="confirm" type="password" minlength="10" maxlength="128" autocomplete="new-password"></label></div><button id="button">Continuar</button></form><p id="message" role="status" aria-live="polite"></p></main>
<script nonce="${nonce}">
const match=location.hash.match(/^#(verificar|restablecer|restablecer-estudiante)\/([a-f0-9]{64})$/);
history.replaceState(null,'',location.pathname);
const form=document.getElementById('form'),message=document.getElementById('message'),button=document.getElementById('button');
if(!match){form.hidden=true;message.textContent='El enlace no es válido. Abre el enlace completo del correo.';}
else {
 const reset=match[1]!=='verificar',studentReset=match[1]==='restablecer-estudiante',token=match[2],minimum=studentReset?8:10;
 document.getElementById('title').textContent=reset?'Nueva contraseña':'Verificar correo';
 document.getElementById('description').textContent=reset?('Elige una contraseña de '+minimum+' a 128 caracteres.'):'Confirma tu correo para activar tu cuenta.';
 document.getElementById('passwords').hidden=!reset;
 form.addEventListener('submit',async event=>{
  event.preventDefault();const password=document.getElementById('password'),confirm=document.getElementById('confirm');
  if(reset&&(password.value.length<minimum||password.value.length>128||password.value!==confirm.value)){message.textContent='Revisa la longitud y que las contraseñas coincidan.';return;}
  button.disabled=true;message.textContent='Procesando…';
  try{const body=reset?{token,password:password.value}:{token};const endpoint=studentReset?'estudiante/restablecer':reset?'restablecer':'verificar-correo';const response=await fetch(location.pathname.replace(/\/enlace$/,'/'+endpoint),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),credentials:'omit',redirect:'error'});
   password.value='';confirm.value='';
   if(response.ok){form.hidden=true;message.textContent=reset?'Contraseña actualizada. Vuelve a la aplicación e inicia sesión.':'Correo verificado. Ya puedes entrar en la aplicación.';}
   else{message.textContent=response.status===429?'Espera un momento antes de volver a intentarlo.':'No se pudo completar. El enlace puede haber vencido o ya fue utilizado; revisa también tu contraseña.';}
  }catch{message.textContent='No pudimos conectar. Vuelve a intentarlo.';}finally{button.disabled=false;}
 });
}
</script></html>`;
}

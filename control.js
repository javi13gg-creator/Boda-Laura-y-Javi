import { byId, request, bind, greeting, attending, serviceUrl, services, exit } from './comun.js?v=1';

const form = byId('control');
bind(form,'estado-acceso',async ({clave})=>{
  const key = clave.trim();
  form.reset();
  const data = await request('admin',key);
  const {openPanel} = await import('./gestion.js?v=3');
  openPanel(key,data,{byId,request,bind,greeting,attending,serviceUrl,services,exit});
});

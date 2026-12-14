'use strict';
// Keep source files independent for editing but deliver one starter script.
// This is also the script executed in the UI and navigation tests.
const fs=require('node:fs');
const sources=['catalog/front.js','lists.js','navigation.js','menus.js','grid.js','app.js'];
const raw='// Generated with node build-start.cjs. Edit the individual source files.\n'+
  sources.map(file=>fs.readFileSync(file,'utf8').trimEnd()).join('\n;\n')+'\n';
// A classic script retains its global API for finish.js and transfer.js.
const output=require('esbuild').transformSync(raw,{minify:true,target:'es2020'}).code;
// Only request the visible row, with the exact same URL and policy as the image.
const heroData={};require('node:vm').runInNewContext(fs.readFileSync('catalog/front.js','utf8'),{window:heroData});
const hero=heroData.FRONT.films.slice(0,5).map(f=>f.p);
const template=fs.readFileSync('index.html','utf8');
const boot=fs.readFileSync('preload.js','utf8').replace('FIRST_POSTERS',JSON.stringify(hero))
  .replace('FIRST_PACKETS',JSON.stringify(heroData.FRONT.packets.us.slice(0,3)));
const preload=require('esbuild').transformSync(boot,{minify:true,target:'es2020'}).code.trim();
const html=template.replace(/<!-- first posters -->[\s\S]*?<!-- end first posters -->/,
  '<!-- first posters -->\n<script>'+preload+'</script>\n<!-- end first posters -->');
function verify(){
  require('node:assert/strict').ok(html===template,'Run node build-start.cjs to refresh the preload links');
  require('node:assert/strict').ok(fs.readFileSync('start.js','utf8')===output,'Run node build-start.cjs');
}
if(require.main===module){
  if(process.argv.includes('--check'))verify();
  else {fs.writeFileSync('start.js',output);if(html!==template)fs.writeFileSync('index.html',html)}
}
module.exports={verify};

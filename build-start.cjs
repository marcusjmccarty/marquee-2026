'use strict';
// Keep source files independent for editing but deliver one starter script.
// This is also the script executed in the UI and navigation tests.
const fs=require('node:fs');
const sources=['catalog/front.js','lists.js','navigation.js','menus.js','grid.js','app.js'];
const raw='// Generated with node build-start.cjs. Edit the individual source files.\n'+
  sources.map(file=>fs.readFileSync(file,'utf8').trimEnd()).join('\n;\n')+'\n';
const output=require('esbuild').transformSync(raw,{minifyWhitespace:true,minifySyntax:true,minifyIdentifiers:false,target:'es2020'}).code;
function verify(){
  require('node:assert/strict').ok(fs.readFileSync('start.js','utf8')===output,'Run node build-start.cjs');
}
if(require.main===module){
  if(process.argv.includes('--check'))verify();
  else fs.writeFileSync('start.js',output);
}
module.exports={verify};

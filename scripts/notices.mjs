import {copyFile,readFile,writeFile,readdir} from 'node:fs/promises'
import {join} from 'node:path'

// Keep the actual license texts from the installed browser packages with the
// static build. Application licensing is independent of dependency notices.
const {dependencies}=JSON.parse(await readFile('package.json','utf8'))
const sections=['ModelShock — third-party software and fonts']
for(const name of Object.keys(dependencies)){
  const dir=join('node_modules',name)
  const meta=JSON.parse(await readFile(join(dir,'package.json'),'utf8'))
  const files=(await readdir(dir)).filter(x=>/^(licen[cs]e|copying|ofl|notice)(\.[a-z]+)?$/i.test(x))
  if(!files.length)throw Error('Check third-party license for '+name)
  sections.push(name+' '+meta.version+' · '+meta.license)
  for(const file of files)sections.push((await readFile(join(dir,file),'utf8')).trim())
}
await writeFile('public/third-party.txt',sections.join('\n\n')+'\n')
await copyFile('LICENSE','public/license.txt')

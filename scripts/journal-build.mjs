import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {buildCatalogue} from './journal-ranking.mjs'

const input=JSON.parse(gunzipSync(readFileSync('data/journal-review.json.gz')))
const output=buildCatalogue(input)
const file='lib/journals.json'
const text=JSON.stringify(output,null,2)+'\n'
if(process.argv.includes('--write'))writeFileSync(file,text)
else assert.equal(readFileSync(file,'utf8')===text,true,'Journal selection drifted. Review the data and run npm run journals:build.')
console.log(output.journals.length,'journals across',Object.keys(output.fields).length-1,'fields plus multidisciplinary.',output.linked,'linked papers in',output.year)

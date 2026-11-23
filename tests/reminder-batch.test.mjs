import test from 'node:test';
import assert from 'node:assert/strict';
import {remindersFromCsv} from '../reminder-batch.mjs';
test('Bangladesh reminder CSV preserves quoted text and normalized recipient',()=>{
 assert.deepEqual(remindersFromCsv('\uFEFF"Name","Phone","Due BDT","Message"\r\n"A","01712345678","30.00","Hello, ""A"""'),[{phone:"8801712345678",message:'Hello, "A"'}]);
});
test('an invalid phone rejects the batch before any sends',()=>{
 assert.throws(()=>remindersFromCsv('Phone,Message\n01712345678,First\nnot-a-number,Second'),/row 3/);
});

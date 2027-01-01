import assert from 'node:assert/strict';
import {saveSessionSample,sessionLog} from '../src/coachLog.js';

let data=null,quota=false;
const key='akRush.form.v1';
globalThis.localStorage={
 getItem:k=>{assert.equal(k,key);return data},
 setItem:(k,value)=>{assert.equal(k,key);if(quota)throw Error('full');data=value}
};
const put=i=>saveSessionSample({mode:'duel',m:{rounds:1,wins:i%2,first:2},context:{level:1,gun:'ak',seconds:5}},i);
for(let i=1;i<=500;i++)put(i);
const a=sessionLog();
assert.equal(a.length,320);assert.equal(a[0].t,181);assert.equal(a.at(-1).t,500);
a[1].m.first=99;
put(501);
const saved=sessionLog();
assert.equal(saved[0].t,182);assert.equal(saved[0].m.first,2);
quota=true;put(502);quota=false;put(503);
assert.deepEqual(sessionLog().slice(-2).map(r=>r.t),[501,503]);
data=JSON.stringify([null,saved[3],{...saved[1],level:9}]);
put(504);
assert.deepEqual(sessionLog().map(r=>r.t),[185,504]);
data=null;put(505);
assert.deepEqual(sessionLog().map(r=>r.t),[505]);
data='[';put(506);
assert.deepEqual(sessionLog().map(r=>r.t),[506]);
put(NaN);put(507);
assert.deepEqual(JSON.parse(data).map(r=>r.t),[506,507]);
console.log('PASS 320-row retention, mutation isolation, failed write, external changes and invalid samples');

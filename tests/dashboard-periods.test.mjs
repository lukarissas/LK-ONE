import test from 'node:test';
import assert from 'node:assert/strict';
import {DASHBOARD_PERIODS,salesWindows,appointmentTone,formatDelta} from '../src/modules/dashboard-periods.mjs';
const end = new Date('2026-12-23T19:00:00Z');
test('sales windows cover every rolling period without gaps, overlap or excessive queries',()=>{
  for(const days of DASHBOARD_PERIODS){
    const windows=salesWindows(end,days);
    assert.equal(windows[0].start,new Date(+end-days*86400000).toISOString());
    assert.equal(windows.at(-1).end,end.toISOString());
    assert.ok(windows.length<=14);
    for(let i=1;i<windows.length;i++)assert.equal(windows[i-1].end,windows[i].start);
  }
  assert.throws(()=>salesWindows(end,0),RangeError);
});
test('unknown appointment states remain neutral and deltas retain signs',()=>{
  assert.equal(appointmentTone('Confirmada'),'positive');
  assert.equal(appointmentTone('Pendiente de reprogramación'),'warning');
  assert.equal(appointmentTone('Cancelada'),'negative');
  assert.equal(appointmentTone('Otro'),'neutral');
  assert.equal(formatDelta(3,1),'+2');
  assert.equal(formatDelta(1,3),'-2');
  assert.equal(formatDelta(3,3),'0');
});

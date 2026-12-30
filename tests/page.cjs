'use strict';
const fs = require('node:fs');
const vm = require('node:vm');

// Minimal controls for offline tests. Only IDs actually present in the page exist.
module.exports = function load(file) {
  const html = fs.readFileSync(process.argv[2] || file, 'utf8');
  const controls = new Map();
  for (const match of html.matchAll(/<[^<>]+\sid="([^"]+)"[^>]*>/g)) {
    const [tag,id] = match;
    const source = /^<select/i.test(tag) ? html.slice(match.index).split("</select>")[0] : tag;
    if (controls.has(id)) throw Error('Duplicate id: ' + id);
    const events = {};
    controls.set(id, {
      id, value: source.match(/\bvalue="([^"]*)"/)?.[1] || '', options: [], style: {},
      add(option) { this.options.push(option); },
      addEventListener(type, fn) { (events[type] ||= []).push(fn); },
      dispatch(type) {
        if (!events[type]) throw Error('Missing ' + type + ' handler: ' + id);
        for (const fn of events[type]) fn.call(this, {target:this});
      },
      querySelectorAll: () => [], querySelector: () => null,
      classList: {toggle() {}, add() {}, remove() {}}, setAttribute() {}, setCustomValidity() {},
    });
  }
  const get = id => controls.get(id);
  const page = vm.createContext({
    document: {getElementById: get, querySelectorAll: () => []},
    window: {}, Option: class { constructor(text, value) { Object.assign(this,{text,value}); } },
  });
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
  if (!scripts.length) throw Error('Missing application script');
  for (const [,code] of scripts) vm.runInContext(code,page,{filename:file, timeout:3000});
  return {page, get};
};

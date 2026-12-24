// Run: cd Server/lib && node --test test/
const test = require('node:test');
const assert = require('node:assert');
const { buildRows, columnsOf } = require('../sub/manner_maker');

function row(lang, char, filled){
	const names = columnsOf(lang).map(c => c.name);
	const open = Object.fromEntries(names.map(n => [ n, new Set(filled[n] || []) ]));
	const [ values ] = buildRows(lang, [ char ], open);
	return Object.fromEntries(names.map((n, i) => [ n, values[i + 1] ]));
}

test('column names match the keys classic.js reads', () => {
	const ko = columnsOf('ko').map(c => c.name);
	assert.strictEqual(ko.length, 24);
	for(const key of [ 'KSH_', 'KSH_X', 'KSH_XL', 'KSH_XLS', 'KSH_LS', 'KKT_XS', 'KAP_S' ]) assert.ok(ko.includes(key), key);
	assert.deepStrictEqual(columnsOf('en').map(c => c.name), [ 'ESH_', 'ESH_X', 'EKT_', 'EKT_X' ]);
});

test('a character continues through its initial sound rule counterpart', () => {
	const r = row('ko', '력', { KSH_: [ '역' ] });
	assert.strictEqual(r.KSH_, true);
	assert.strictEqual(r.KSH_X, false);
	assert.strictEqual(row('ko', '역', { KSH_: [ '력' ] }).KSH_, false);
});

test('english three letter tails also continue from their last two letters', () => {
	assert.strictEqual(row('en', 'ing', { EKT_: [ 'ng' ] }).EKT_, true);
	assert.strictEqual(row('en', 'ing', { ESH_: [ 'ng' ] }).ESH_, false);
});

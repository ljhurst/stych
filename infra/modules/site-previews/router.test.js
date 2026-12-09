const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const sandbox = {};
const source = fs.readFileSync(path.join(__dirname, 'router.js'), 'utf8');
vm.runInNewContext(source, sandbox);

const host = (label) => `${label}.preview.bylukehurst.com`;

test('maps a preview host to the project and pull request prefix', () => {
  assert.equal(
    sandbox.route(host('bracket-clash-pr-12'), '/assets/app.js'),
    '/bracket-clash/pr-12/assets/app.js',
  );
});

test('keeps hyphens in the project name', () => {
  assert.equal(
    sandbox.route(host('train-spotting-pr-3'), '/style.css'),
    '/train-spotting/pr-3/style.css',
  );
});

test('serves index.html for the root and for directories', () => {
  assert.equal(sandbox.route(host('fife-pr-7'), '/'), '/fife/pr-7/index.html');
  assert.equal(sandbox.route(host('fife-pr-7'), '/about'), '/fife/pr-7/about/index.html');
  assert.equal(sandbox.route(host('fife-pr-7'), '/about/'), '/fife/pr-7/about/index.html');
});

test('rejects hosts that are not a project and pull request', () => {
  assert.equal(sandbox.route(host('fife'), '/'), null);
  assert.equal(sandbox.route(host('fife-pr-x'), '/'), null);
  assert.equal(sandbox.route(host('-pr-4'), '/'), null);
});

test('rejects paths that climb out of the prefix', () => {
  assert.equal(sandbox.route(host('fife-pr-7'), '/../other-pr-1/index.html'), null);
});

const requestEvent = (label, uri = '/') => ({
  context: { eventType: 'viewer-request' },
  request: { uri, headers: { host: { value: host(label) } } },
});

const responseEvent = (headers) => ({
  context: { eventType: 'viewer-response' },
  response: { statusCode: 200, headers },
});

test('answers 404 for a host it cannot route', () => {
  const response = sandbox.handler(requestEvent('nope'));
  assert.equal(response.statusCode, 404);
});

test('rewrites the request uri for a routable host', () => {
  const request = sandbox.handler(requestEvent('fife-pr-7'));
  assert.equal(request.uri, '/fife/pr-7/index.html');
});

test('serves the policy stored on the object as the content security policy', () => {
  const response = sandbox.handler(
    responseEvent({ 'x-amz-meta-csp': { value: "default-src 'self'" } }),
  );
  assert.equal(response.headers['content-security-policy'].value, "default-src 'self'");
  assert.deepEqual(Object.keys(response.headers), ['content-security-policy']);
});

test('serves the response unchanged when the object has no stored policy', () => {
  const response = sandbox.handler(responseEvent({}));
  assert.deepEqual(response.headers, {});
});

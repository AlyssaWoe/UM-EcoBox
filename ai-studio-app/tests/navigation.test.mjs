import test from 'node:test';
import assert from 'node:assert/strict';
import { mainNavigation } from '../src/lib/navigation.ts';

const student = { role: 'STUDENT', status: 'ACTIVE' };
const blocked = { role: 'STUDENT', status: 'BLOCKED' };
const committee = { role: 'ADMIN' };
const destinations = user => mainNavigation(user).map(({ label, to }) => [label, to]);
const publicLinks = [['Home', '/'], ['Map', '/map']];

test('Visitors retain the phone Log in destination on the homepage', () => {
  assert.deepEqual(destinations(null), [...publicLinks, ['Log in', '/login']]);
});

test('Active and blocked students retain My Box on the homepage and dashboard', () => {
  for (const user of [student, blocked]) {
    assert.deepEqual(destinations(user), [...publicLinks, ['My Box', '/student']]);
  }
});

test('Committee accounts keep their role-specific console link on every page', () => {
  assert.deepEqual(destinations(committee), [...publicLinks, ['Committee Console', '/admin']]);
});

test('Logging in and out replaces the account tab without retaining the prior role', () => {
  assert.equal(mainNavigation(null).at(-1).to, '/login');
  assert.equal(mainNavigation(student).at(-1).to, '/student');
  assert.equal(mainNavigation(committee).at(-1).to, '/admin');
  assert.equal(mainNavigation(null).at(-1).to, '/login');
});

test('Visitor login access and exact Home active matching are retained', () => {
  assert.equal(mainNavigation(student)[0].end, true);
  assert.equal(mainNavigation(student)[1].to, '/map');
});

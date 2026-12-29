import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatCpuMilli,
  formatMemoryBytes,
  roundedBytes,
  roundedCores,
  roundedMilli,
  roundedResource,
  workedOut
} from './format.ts';

const MIB = 1024 * 1024;

test('a CPU request reads in millicores below a core and in cores from one', () => {
  assert.equal(formatCpuMilli(420), '420m');
  assert.equal(formatCpuMilli(10), '10m');
  assert.equal(formatCpuMilli(1000), '1 核');
  assert.equal(formatCpuMilli(1500), '1.5 核');
  assert.equal(formatCpuMilli(2050), '2.05 核');
  assert.equal(formatCpuMilli(1500, 'cores'), '1.5 cores');
  assert.equal(formatCpuMilli(0), '0m');
  assert.equal(formatCpuMilli(null), '-');
  assert.equal(formatCpuMilli(Number.NaN), '-');
});

test('configured memory uses readable binary units', () => {
  assert.equal(formatMemoryBytes(320 * MIB), '320 MiB');
  assert.equal(formatMemoryBytes(420 * MIB), '420 MiB');
  assert.equal(formatMemoryBytes(1024 * MIB), '1 GiB');
  assert.equal(formatMemoryBytes(2048 * MIB), '2 GiB');
  assert.equal(formatMemoryBytes(1088 * MIB), '1.06 GiB');
  assert.equal(formatMemoryBytes(0), '0 MiB');
  assert.equal(formatMemoryBytes(320.5 * MIB), '320.5 MiB');
  assert.equal(formatMemoryBytes(3498861554), '3.26 GiB');
  assert.equal(formatMemoryBytes(undefined), '-');
});

test('a measured or recommended figure keeps the digits that matter', () => {
  assert.equal(roundedMilli(63.4), '63m');
  assert.equal(roundedMilli(793), '790m');
  assert.equal(roundedMilli(1636), '1.6 核');
  assert.equal(roundedMilli(999), '1 核');
  assert.equal(roundedMilli(123_456), '123 核');
  assert.equal(roundedBytes(63 * MIB), '63 MiB');
  assert.equal(roundedBytes(793 * MIB), '790 MiB');
  assert.equal(roundedBytes(1020 * MIB), '1 GiB');
  assert.equal(roundedBytes(1234 * MIB), '1.2 GiB');
  assert.equal(roundedBytes(250 * 1024 * MIB), '250 GiB');
  assert.equal(roundedMilli(null), '-');
  assert.equal(roundedBytes(Number.NaN), '-');
});

test('the resource analysis writes a rounded CPU figure in its own words', () => {
  assert.equal(roundedCores(0.0634), '63 mCPU');
  assert.equal(roundedCores(0.793), '790 mCPU');
  assert.equal(roundedCores(1.636), '1.6 cores');
  assert.equal(roundedCores(0.9999), '1 core');
  assert.equal(roundedCores(0), '0 cores');
  assert.equal(roundedCores(undefined), '-');
});

test('only a worked out figure of a recommendation is rounded', () => {
  assert.equal(workedOut('algorithm'), true);
  assert.equal(workedOut('rule'), true);
  assert.equal(workedOut('module_default'), false);
  assert.equal(workedOut(undefined), false);
  assert.equal(roundedResource('cpu', 1636), '1.6 核');
  assert.equal(roundedResource('memory', 1234 * MIB), '1.2 GiB');
  assert.equal(roundedResource('replicas', 3), '3');
  assert.equal(roundedResource('cpu', undefined), '');
});

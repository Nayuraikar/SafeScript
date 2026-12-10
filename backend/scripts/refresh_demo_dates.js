#!/usr/bin/env node
'use strict';

/**
 * Idempotent demo-date refresher.
 *
 * Purpose: keep the *seeded demo dataset* looking current without rewriting
 * dates on every run. It applies a single uniform offset to prescription
 * start/end dates only when the newest prescription start date predates the
 * target year. Durations are preserved exactly. Date of birth, createdAt, and
 * all clinical content are never modified.
 *
 * This script is intentionally opt-in:
 *   node scripts/refresh_demo_dates.js            # dry run
 *   node scripts/refresh_demo_dates.js --apply    # write changes
 *
 * It must not be run against a production database containing genuine
 * historical records. It is scoped to the synthetic demo dataset.
 */

const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

function parseArgs(argv) {
  const args = { apply: false, target: '2026-12-10' };
  for (const a of argv.slice(2)) {
    if (a === '--apply') args.apply = true;
    else if (a.startsWith('--target=')) args.target = a.slice('--target='.length);
  }
  return args;
}

function startOfYear(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
}

async function main() {
  const args = parseArgs(process.argv);
  const target = new Date(`${args.target}T00:00:00.000Z`);
  if (Number.isNaN(target.getTime())) throw new Error(`Invalid --target date: ${args.target}`);

  const prescriptions = await prisma.prescription.findMany({
    select: { id: true, startDate: true, endDate: true },
  });

  if (!prescriptions.length) {
    console.log('No prescriptions found; nothing to refresh.');
    return;
  }

  const newest = prescriptions.reduce(
    (max, p) => (p.startDate > max ? p.startDate : max),
    prescriptions[0].startDate
  );

  let offsetMs = 0;
  if (newest < startOfYear(target)) {
    offsetMs = startOfYear(target).getTime() - newest.getTime();
  }

  const appointmentPatients = await prisma.patient.findMany({
    where: { nextAppointment: { not: null } },
    select: { id: true, name: true, nextAppointment: true },
  });

  const now = new Date();
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const appointmentChanges = [];
  for (const p of appointmentPatients) {
    if (!p.nextAppointment) continue;
    if (p.nextAppointment.getTime() < now.getTime()) {
      const weeks = Math.ceil((now.getTime() - p.nextAppointment.getTime()) / weekMs) + 1;
      appointmentChanges.push({
        id: p.id,
        name: p.name,
        from: p.nextAppointment,
        to: new Date(p.nextAppointment.getTime() + weeks * weekMs),
      });
    }
  }

  console.log('Demo-date refresh plan');
  console.log('----------------------');
  console.log(`Prescriptions scanned : ${prescriptions.length}`);
  console.log(`Newest start date      : ${newest.toISOString().slice(0, 10)}`);
  console.log(`Target year           : ${target.getUTCFullYear()}`);
  console.log(`Uniform offset         : ${offsetMs === 0 ? '0 (already current)' : `${(offsetMs / 86400000).toFixed(1)} days`}`);
  console.log(`Appointments to move   : ${appointmentChanges.length}`);
  appointmentChanges.forEach((c) =>
    console.log(`  - ${c.name}: ${c.from.toISOString()} -> ${c.to.toISOString()}`)
  );

  if (!args.apply) {
    console.log('\nDry run only. Re-run with --apply to write these changes.');
    return;
  }

  let updatedPrescriptions = 0;
  if (offsetMs > 0) {
    // One transaction keeps the relative intervals consistent.
    await prisma.$transaction(
      prescriptions.map((p) =>
        prisma.prescription.update({
          where: { id: p.id },
          data: {
            startDate: new Date(p.startDate.getTime() + offsetMs),
            endDate: p.endDate ? new Date(p.endDate.getTime() + offsetMs) : null,
          },
        })
      )
    );
    updatedPrescriptions = prescriptions.length;
  }

  for (const c of appointmentChanges) {
    await prisma.patient.update({
      where: { id: c.id },
      data: { nextAppointment: c.to },
    });
  }

  console.log(
    `\nApplied: ${updatedPrescriptions} prescriptions shifted, ${appointmentChanges.length} appointments moved.`
  );
}

main()
  .catch((err) => {
    console.error('Demo-date refresh failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

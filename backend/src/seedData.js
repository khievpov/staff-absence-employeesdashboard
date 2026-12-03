// Sample data, with absence dates relative to today so the dashboard
// always has something current to show.
const { today, addDays, isWeekend, workingDaysBetween } = require('./utils/dates');

const employees = [
  ['EMP-001', 'Sokha Chan', 'sokha.chan@company.com', 'Engineering', 'Senior Developer', '2019-03-11'],
  ['EMP-002', 'Dara Kim', 'dara.kim@company.com', 'Engineering', 'Frontend Developer', '2021-07-01'],
  ['EMP-003', 'Maly Sok', 'maly.sok@company.com', 'Human Resources', 'HR Manager', '2018-01-15'],
  ['EMP-004', 'Vannak Heng', 'vannak.heng@company.com', 'Finance', 'Accountant', '2020-05-20'],
  ['EMP-005', 'Sreyneang Lim', 'sreyneang.lim@company.com', 'Marketing', 'Marketing Lead', '2017-09-04'],
  ['EMP-006', 'Piseth Ouk', 'piseth.ouk@company.com', 'Sales', 'Account Executive', '2022-02-14'],
  ['EMP-007', 'Chenda Pov', 'chenda.pov@company.com', 'Support', 'Support Specialist', '2023-04-03'],
  ['EMP-008', 'Rithy Nhem', 'rithy.nhem@company.com', 'Operations', 'Operations Manager', '2016-11-21'],
  ['EMP-009', 'Bopha Seng', 'bopha.seng@company.com', 'Engineering', 'QA Engineer', '2022-08-08'],
  ['EMP-010', 'Kosal Meas', 'kosal.meas@company.com', 'Sales', 'Sales Manager', '2015-06-30'],
  ['EMP-011', 'Sophea Tep', 'sophea.tep@company.com', 'Finance', 'Financial Analyst', '2024-01-08'],
  ['EMP-012', 'Visal Chhay', 'visal.chhay@company.com', 'Support', 'Support Lead', '2019-10-17', 'Inactive'],
];

// [employeeIndex, type, startOffset, length (calendar days), status, reason]
const absences = [
  [0, 'Annual Leave', -1, 3, 'Approved', 'Family trip to Siem Reap'],
  [1, 'Sick Leave', 0, 1, 'Approved', 'Flu and fever'],
  [2, 'Training', 0, 2, 'Approved', 'HR compliance workshop'],
  [3, 'Annual Leave', 5, 5, 'Pending', 'Year-end holiday'],
  [4, 'Personal Leave', 2, 1, 'Pending', 'Moving to a new apartment'],
  [5, 'Annual Leave', -20, 4, 'Approved', 'Wedding of a relative'],
  [6, 'Sick Leave', -10, 2, 'Approved', 'Dental surgery recovery'],
  [7, 'Unpaid Leave', 14, 3, 'Pending', 'Personal matters abroad'],
  [8, 'Annual Leave', -40, 5, 'Approved', 'Vacation in Kampot'],
  [9, 'Annual Leave', 8, 2, 'Rejected', 'Long weekend getaway'],
  [10, 'Personal Leave', -5, 1, 'Approved', 'Bank and visa appointment'],
  [0, 'Sick Leave', -30, 1, 'Approved', 'Migraine'],
  [1, 'Annual Leave', 20, 5, 'Pending', 'Holiday with family'],
  [3, 'Sick Leave', -60, 2, 'Approved', 'Food poisoning'],
  [4, 'Annual Leave', -75, 7, 'Approved', 'Overseas vacation'],
  [5, 'Training', 10, 2, 'Approved', 'Sales negotiation course'],
  [6, 'Annual Leave', -100, 3, 'Approved', 'Khmer New Year extension'],
  [8, 'Personal Leave', 1, 1, 'Cancelled', 'Errand (no longer needed)'],
  [9, 'Sick Leave', -2, 1, 'Approved', 'Back pain'],
  [10, 'Annual Leave', 30, 3, 'Pending', 'Trip to visit parents'],
];

function buildSeed() {
  const now = new Date().toISOString();
  const t = today();
  const db = { counters: { employees: 0, absences: 0 }, employees: [], absences: [] };

  employees.forEach(([code, fullName, email, department, position, hireDate, status = 'Active']) => {
    db.counters.employees += 1;
    db.employees.push({
      id: db.counters.employees, code, fullName, email, phone: '', department, position,
      hireDate, annualLeaveQuota: 18, status, createdAt: now, updatedAt: now,
    });
  });

  absences.forEach(([empIdx, type, offset, length, status, reason]) => {
    let startDate = addDays(t, offset);
    while (isWeekend(startDate)) startDate = addDays(startDate, 1); // seeds must follow the same rules as the API
    const endDate = addDays(startDate, length - 1);
    db.counters.absences += 1;
    db.absences.push({
      id: db.counters.absences,
      employeeId: empIdx + 1,
      type, startDate, endDate, halfDay: false,
      days: Math.max(workingDaysBetween(startDate, endDate), 0),
      reason,
      medicalCertificate: type === 'Sick Leave' && length > 2,
      status,
      reviewComment: status === 'Rejected' ? 'Team is short-staffed that week' : '',
      reviewedAt: status === 'Pending' ? null : now,
      createdAt: now, updatedAt: now,
    });
  });

  return db;
}

module.exports = { buildSeed };

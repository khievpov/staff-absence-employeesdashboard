-- Staff absence schema.
-- Business rules live in the API, but the most important ones are also
-- enforced here so bad data can never get in, even by a direct SQL insert.

CREATE EXTENSION IF NOT EXISTS btree_gist;  -- needed for the overlap constraint

-- Keep updated_at current on every UPDATE.
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE employees (
  id                  SERIAL PRIMARY KEY,
  code                VARCHAR(12)  NOT NULL UNIQUE,
  full_name           VARCHAR(100) NOT NULL,
  email               VARCHAR(120) NOT NULL,
  phone               VARCHAR(20)  NOT NULL DEFAULT '',
  department          VARCHAR(50)  NOT NULL,
  position            VARCHAR(80)  NOT NULL,
  hire_date           DATE         NOT NULL,
  annual_leave_quota  SMALLINT     NOT NULL DEFAULT 18 CHECK (annual_leave_quota BETWEEN 0 AND 40),
  status              VARCHAR(10)  NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX employees_email_lower_key ON employees (lower(email));
CREATE INDEX employees_department_idx ON employees (department);

CREATE TRIGGER employees_updated_at BEFORE UPDATE ON employees
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE absences (
  id                   SERIAL PRIMARY KEY,
  -- RESTRICT: an employee with absence history cannot be deleted.
  employee_id          INTEGER      NOT NULL REFERENCES employees (id) ON DELETE RESTRICT,
  type                 VARCHAR(30)  NOT NULL CHECK (type IN (
                         'Annual Leave', 'Sick Leave', 'Personal Leave', 'Unpaid Leave',
                         'Maternity/Paternity', 'Training', 'Other')),
  start_date           DATE         NOT NULL,
  end_date             DATE         NOT NULL,
  half_day             BOOLEAN      NOT NULL DEFAULT false,
  days                 NUMERIC(5,1) NOT NULL CHECK (days > 0),
  reason               VARCHAR(500) NOT NULL,
  medical_certificate  BOOLEAN      NOT NULL DEFAULT false,
  status               VARCHAR(10)  NOT NULL DEFAULT 'Pending'
                         CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Cancelled')),
  review_comment       VARCHAR(300) NOT NULL DEFAULT '',
  reviewed_at          TIMESTAMPTZ,
  created_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),

  CONSTRAINT absences_dates_order CHECK (end_date >= start_date),
  CONSTRAINT absences_half_day_single CHECK (NOT half_day OR start_date = end_date),

  -- No two pending/approved absences for the same employee may overlap.
  CONSTRAINT absences_no_overlap EXCLUDE USING gist (
    employee_id WITH =,
    daterange(start_date, end_date, '[]') WITH &&
  ) WHERE (status IN ('Pending', 'Approved'))
);

CREATE INDEX absences_employee_idx ON absences (employee_id);
CREATE INDEX absences_status_idx ON absences (status);
CREATE INDEX absences_dates_idx ON absences (start_date, end_date);

CREATE TRIGGER absences_updated_at BEFORE UPDATE ON absences
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

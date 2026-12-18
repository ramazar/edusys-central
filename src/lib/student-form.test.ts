import { expect, it } from "vitest";
import { newStudentForm } from "./student-form";

it("starts each new student with empty personal details and fresh defaults", () => {
  const previous = newStudentForm(new Date("2026-12-18T12:00:00Z"), "OLD");
  Object.assign(previous, { full_name: "Previous student", grade_id: 12, section_id: "old-section", guardian_name: "Parent", guardian_phone: "123", guardian_relation: "Mother", address: "Old address", gender: "female", birth_date: "2008-01-01", notes: "Old notes", is_active: false });
  expect(newStudentForm(new Date("2026-12-19T12:00:00Z"), "NEW")).toEqual({
    student_number: "NEW", full_name: "", grade_id: 1, section_id: "",
    guardian_name: "", guardian_phone: "", guardian_relation: "", address: "",
    enrollment_date: "2026-12-19", academic_year: "2026-2027",
    gender: "", birth_date: "", notes: "", is_active: true,
  });
});
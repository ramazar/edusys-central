/** Fresh values for each new student; never reuse the previous form state. */
export function newStudentForm(now = new Date(), studentNumber = "") {
  const year = now.getFullYear();
  return {
    student_number: studentNumber,
    full_name: "",
    grade_id: 1,
    section_id: "",
    guardian_name: "",
    guardian_phone: "",
    guardian_relation: "",
    address: "",
    enrollment_date: now.toISOString().slice(0, 10),
    academic_year: `${year}-${year + 1}`,
    gender: "",
    birth_date: "",
    notes: "",
    is_active: true,
  };
}
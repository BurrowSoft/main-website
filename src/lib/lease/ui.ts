// The lease page's own words. Thai first: that's how the page opens. The agreement itself is always in both.
export type Lang = "th" | "en";
export const langOf = (v: unknown): Lang => (v === "en" ? "en" : "th");

const en = {
  title: "Lease agreement", password: "Password", open: "Open", checking: "Checking…",
  last: "Use last contract's information", lastNote: "Everything below is from the last contract. Only the start and end dates can be changed. Turn this off to fill it in yourself.",
  start: "Start date", end: "End date", lessee: "Lessee", person: (i: number) => `Person ${i} under the lessee`,
  name: "Name, with title", passport: "Passport number", nationality: "Nationality", choose: "Choose", others: "Number of people under the lessee",
  per: "Rent is", month: "Monthly", day: "Daily", rentMonth: "Amount per month (baht)", rentDay: "Amount per day (baht)",
  upfront: "Upfront payment (baht)", grace: "Grace period for late rent (days)", fine: "Fine per day after that (baht)", whole: "Whole numbers only",
  hasDeposit: "Has deposit", deposit: "Deposit (baht)", hasWitness: "Has witness", witness: "Witness name, with title",
  lessor: "Lessor (filled in for you)", lName: "Name", lId: "Thai ID", lBank: "Bank", lAccount: "Account", lCondo: "Condo",
  download: "Download PDF", making: "Making the PDF…",
  failed: "That didn't work. Please try again.", offline: "No connection. Please try again.", tooMuch: "That's too much text.",
  notSet: "This page isn't set up yet.", wait: "Too many wrong passwords. Please try again in 15 minutes.", wrong: "That password isn't right.",
  noPdf: "The PDF couldn't be made. Please try again.",
  eStart: "Enter the start date.", eEnd: "Enter the end date.", eOrder: "The end date is before the start date.",
  eMany: (n: number) => `At most ${n} people under the lessee.`,
  who: (i: number) => (i ? `person ${i}` : "the lessee"),
  eName: (who: string) => `Enter the name of ${who}.`, ePassport: (who: string) => `Enter the passport number of ${who}.`,
  eLetters: (who: string) => `The name or passport number of ${who} has a character the PDF can't show, or is too long.`,
  eNationality: (who: string) => `Choose the nationality of ${who}.`,
  eDeposit: "Enter the deposit in whole baht.", eUpfront: "Enter the upfront payment in whole baht.", eRent: "Enter the rent in whole baht.", eFine: "Enter the fine per day in whole baht.",
  eGrace: "Enter the grace period: 1 to 90 days.", ePer: "Choose monthly or daily.",
  eWitness: "Enter the name of the witness.", eWitnessLetters: "The name of the witness has a character the PDF can't show, or is too long.",
};

const th: typeof en = {
  title: "สัญญาเช่า", password: "รหัสผ่าน", open: "เปิด", checking: "กำลังตรวจสอบ…",
  last: "ใช้ข้อมูลจากสัญญาฉบับล่าสุด", lastNote: "ข้อมูลทั้งหมดด้านล่างมาจากสัญญาฉบับล่าสุด แก้ไขได้เฉพาะวันที่เริ่มและวันที่สิ้นสุดสัญญา ปิดตัวเลือกนี้หากต้องการกรอกเอง",
  start: "วันที่เริ่มสัญญา", end: "วันที่สิ้นสุดสัญญา", lessee: "ผู้เช่า", person: (i) => `ผู้พักอาศัยร่วมคนที่ ${i}`,
  name: "ชื่อ-นามสกุล พร้อมคำนำหน้า", passport: "เลขที่หนังสือเดินทาง", nationality: "สัญชาติ", choose: "เลือก", others: "จำนวนผู้พักอาศัยร่วมกับผู้เช่า",
  per: "คิดค่าเช่าเป็น", month: "รายเดือน", day: "รายวัน", rentMonth: "ค่าเช่าต่อเดือน (บาท)", rentDay: "ค่าเช่าต่อวัน (บาท)",
  upfront: "เงินที่ชำระล่วงหน้า (บาท)", grace: "ระยะผ่อนผันเมื่อชำระค่าเช่าล่าช้า (วัน)", fine: "ค่าปรับต่อวันหลังจากนั้น (บาท)", whole: "กรอกเป็นจำนวนเต็มเท่านั้น",
  hasDeposit: "มีเงินประกัน", deposit: "เงินประกัน (บาท)", hasWitness: "มีพยาน", witness: "ชื่อ-นามสกุลพยาน พร้อมคำนำหน้า",
  lessor: "ผู้ให้เช่า (กรอกไว้ให้แล้ว)", lName: "ชื่อ", lId: "เลขประจำตัวประชาชน", lBank: "ธนาคาร", lAccount: "เลขที่บัญชี", lCondo: "ที่อยู่ห้องชุด",
  download: "ดาวน์โหลด PDF", making: "กำลังสร้าง PDF…",
  failed: "ดำเนินการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง", offline: "ไม่มีการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง", tooMuch: "ข้อความยาวเกินไป",
  notSet: "หน้านี้ยังไม่ได้ตั้งค่า", wait: "ใส่รหัสผ่านผิดหลายครั้งเกินไป กรุณาลองใหม่ใน 15 นาที", wrong: "รหัสผ่านไม่ถูกต้อง",
  noPdf: "สร้าง PDF ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง",
  eStart: "กรุณากรอกวันที่เริ่มสัญญา", eEnd: "กรุณากรอกวันที่สิ้นสุดสัญญา", eOrder: "วันที่สิ้นสุดอยู่ก่อนวันที่เริ่มสัญญา",
  eMany: (n) => `มีผู้พักอาศัยร่วมได้ไม่เกิน ${n} คน`,
  who: (i) => (i ? `ผู้พักอาศัยร่วมคนที่ ${i}` : "ผู้เช่า"),
  eName: (who) => `กรุณากรอกชื่อของ${who}`, ePassport: (who) => `กรุณากรอกเลขที่หนังสือเดินทางของ${who}`,
  eLetters: (who) => `ชื่อหรือเลขที่หนังสือเดินทางของ${who} มีอักขระที่ PDF แสดงไม่ได้ หรือยาวเกินไป`,
  eNationality: (who) => `กรุณาเลือกสัญชาติของ${who}`,
  eDeposit: "กรุณากรอกเงินประกันเป็นจำนวนเต็มบาท", eUpfront: "กรุณากรอกเงินที่ชำระล่วงหน้าเป็นจำนวนเต็มบาท", eRent: "กรุณากรอกค่าเช่าเป็นจำนวนเต็มบาท", eFine: "กรุณากรอกค่าปรับต่อวันเป็นจำนวนเต็มบาท",
  eGrace: "กรุณากรอกระยะผ่อนผัน 1 ถึง 90 วัน", ePer: "กรุณาเลือกรายเดือนหรือรายวัน",
  eWitness: "กรุณากรอกชื่อพยาน", eWitnessLetters: "ชื่อพยานมีอักขระที่ PDF แสดงไม่ได้ หรือยาวเกินไป",
};

export const UI = { th, en };

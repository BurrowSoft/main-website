// The agreement's own wording, with blanks for the people, the dates, the money and the lessor's side. Nothing about
// a real person is in this file: the lessor's side comes from LEASE_PRESETS. **x** is bold.
// What the paper agreement doesn't have: a daily rent (2, and 7.2 in English) the grace days and the fine
// per day (2), the upfront amount (2.1),
// an agreement without a deposit (3, 6.3, 6.4 and 7.3) and one without a witness (9).
import type { LeaseForm, LeasePresets, Person } from "./form";
import { baht, country, dayEn, dayTh, wordsEn, wordsTh } from "./words";

export type Block =
  | { kind: "title" | "p" | "tight"; text: string }
  | { kind: "h"; text: string; before?: number; after?: number; page?: true }
  | { kind: "sign"; role: string; name: string }
  | { kind: "list"; title: string; head: string[]; rows: string[] };

export const LIST = [
  "กุญแจห้องภายในห้องทั้งหมด (Key room)", "โต๊ะทีวี (TV Table)", "เตียงกับที่นอน (Bed+Mattress)", "ชุดที่นอน (Bed Set: Sheet, Pillow Case, Duvet)",
  "ตู้เสื้อผ้า (Wardrobe)", "Lamp in room", "Television", "Refrigerator", "Washing Machine", "Microwave", "Flower, vase, and decoration things",
  "ผ้าม่าน (Curtain)", "จาน, ช้อนส้อม (Plate, Spoon, Fork)", "ถังขยะ (Trash)", "โต๊ะกินข้าว+เก้าอี้กินข้าว (Table & Chairs)", "ชั้นวางรองเท้า (Shoes Case)",
  "โซฟา (Sofa)", "โต๊ะทำงานและเก้าอี้ทำงาน (Working Table & Chairs)", "ชั้นวางของ (Shelf)", "เครื่องครัว (Kitchenware)", "เครื่องดูดฝุ่น (Vacuum)",
  "แอร์ภายในห้อง (Air condition with remote)", "ค่าล้างแอร์ ทุกเครื่อง (Air conditioner cleaning cost)", "ค่าทำความสะอาดห้องหลังแจ้งย้ายออก (Cleaning fee)",
];

const personEn = (p: Person, bold: boolean) =>
  `${bold ? `**${p.name}**` : p.name} (Nationality: ${country(p.nationality, "en")}, Passport: ${p.passport})`;
const personTh = (p: Person) =>
  `**${p.name}** (สัญชาติ: ${country(p.nationality, "th")}, หนังสือเดินทาง: ${p.passport})`;

/** pages: the pages the list of furniture is on, "9-11". */
export function leaseBlocks(f: LeaseForm, l: LeasePresets, pages: string): Block[] {
  const people = [f.lessee, ...f.others];
  const month = f.per === "month";
  const deposit = f.deposit;
  const days = `${f.grace} ${f.grace === 1 ? "day" : "days"}`;
  const p = (text: string): Block => ({ kind: "p", text });
  const h = (text: string, before?: number, after?: number): Block => ({ kind: "h", text, before, after });
  const sumEn = (n: number) => `(${wordsEn(n)} Thai Baht)`;
  const sumTh = (n: number) => `(${wordsTh(n)}บาทถ้วน)`;
  return [
    { kind: "title", text: "**LEASE AGREEMENT / สัญญาเช่า**" },
    p(`**Date / วันที่:** ${dayEn(f.start)} / ${dayTh(f.start)}`),
    p(`**Written at:** ${l.addressEn}`),
    p(`**สถานที่ทำสัญญา:** ${l.addressTh}`),
    p(`This agreement is made between ${people.map((x, i) => personEn(x, i === 0)).join(" and ")}, hereinafter called **"Lessee"**.`),
    p(`สัญญาฉบับนี้ทำขึ้นระหว่าง ${people.map(personTh).join(" และ ")} ซึ่งต่อไปนี้เรียกว่า **“ผู้เช่า”**`),
    p(`And **${l.lessorEn}** (Nationality: Thai, ID No: ${l.lessorId}), hereinafter called **"Lessor"**.`),
    p(`และ **${l.lessorTh}** (สัญชาติ: ไทย, เลขประจำตัวประชาชน: ${l.lessorId}) ซึ่งต่อไปนี้เรียกว่า **“ผู้ให้เช่า”**`),
    p(`Whereas the Lessor is the owner of ${l.addressEn}, and all premises including all fixtures and fittings, (list attached), hereinafter called **"Premises"**.`),
    p(`โดยผู้ให้เช่า เป็นเจ้าของ ${l.addressTh} ซึ่งรวมถึงอุปกรณ์ตกแต่งที่อยู่ภายในบริเวณขอบเขตที่มีกรรมสิทธิ์โดยถูกต้อง ตามที่ระบุไว้ในสัญญาหน้าที่ ${pages} ซึ่งต่อไปนี้เรียกว่า **“ทรัพย์สิน”**`),
    p("Whereas the Lessor desires to let and the Lessee desires to rent the Premises under the terms and conditions set forth in this agreement as follows:"),
    p("ซึ่ง ผู้ให้เช่า ต้องการให้เช่า และ ผู้เช่า ตกลงจะเช่า ทรัพย์สิน โดยทั้ง 2 ฝ่ายตกลงกันตามเงื่อนไขดังต่อไปนี้"),

    h("1. LEASE TERM / ระยะเวลาของสัญญา"),
    p(`The term of this agreement shall commence from **${dayEn(f.start)}** and remain valid until **${dayEn(f.end)}**, unless terminated earlier in accordance with this Agreement.`),
    p(`ระยะเวลาเช่ากำหนดไว้โดยเริ่มสัญญาวันที่ **${dayTh(f.start)}** และสิ้นสุดวันที่ **${dayTh(f.end)}** เว้นแต่จะมีการบอกเลิกสัญญาก่อนกำหนดตามเงื่อนไขในสัญญาฉบับนี้`),

    h("2. RENTAL AND CAM FEE / ค่าเช่าและค่าส่วนกลาง"),
    ...(month
      ? [
          p(`The rent shall be **Baht ${baht(f.rent)}** ${sumEn(f.rent)} per month and shall be paid not later than the **30th** of each month by transfer such money to the specified bank.`),
          p(`ค่าเช่า ทรัพย์สิน คิดเป็นจำนวนเงินเดือนละ **${baht(f.rent)} บาท** ${sumTh(f.rent)} และต้องชำระไม่เกินวันที่ **30** ของทุกเดือน โดยการโอนเงินเข้าธนาคารที่ระบุไว้`),
        ]
      : [
          p(`The rent shall be **Baht ${baht(f.rent)}** ${sumEn(f.rent)} per day and shall be paid by transfer such money to the specified bank.`),
          p(`ค่าเช่า ทรัพย์สิน คิดเป็นจำนวนเงินวันละ **${baht(f.rent)} บาท** ${sumTh(f.rent)} โดยการโอนเงินเข้าธนาคารที่ระบุไว้`),
        ]),
    p(`**Bank:** ${l.bankEn}. **Branch:** ${l.branchEn}.`),
    p(`**ธนาคาร:** ${l.bankTh}. **สาขา:** ${l.branchTh}`),
    p(`**Account Name:** ${l.lessorEn}. **Account No:** ${l.account}.`),
    p(`**ชื่อบัญชี:** ${l.lessorTh}. **เลขที่บัญชี:** ${l.account}`),
    { kind: "p", text: "" },
    p(`If the delay is more than ${days}, there is a penalty of **Baht ${baht(f.fine)}** ${sumEn(f.fine)} for each day of delay after that.`),
    p(`หากล่าช้าเกินกว่ากำหนด ${f.grace} วัน มีเบี้ยปรับวันละ **${baht(f.fine)} บาท** ${sumTh(f.fine)} สำหรับแต่ละวันที่ล่าช้าหลังจากนั้น`),
    p(`**2.1** The first payment of rent, **Baht ${baht(f.upfront)}** ${sumEn(f.upfront)}, is paid on the execution of this agreement.`),
    p(`ผู้เช่า ได้ชำระค่าเช่า${month && f.upfront === f.rent ? "สำหรับเดือนแรกของสัญญา" : "งวดแรกของสัญญา"} จำนวน **${baht(f.upfront)} บาท** ${sumTh(f.upfront)} เรียบร้อยแล้วในวันที่เซ็นสัญญาฉบับนี้`),
    p("**2.2** Lessor will pay the Community, Administration and Maintenance Fee."),
    p("ผู้ให้เช่า เป็นผู้ชำระค่าส่วนกลางที่เรียกเก็บโดยนิติบุคคลของโครงการที่ ทรัพย์สิน นี้ ตั้งอยู่"),

    h("3.SECURITY DEPOSIT / รายละเอียดเงินประกันสัญญา"),
    ...(deposit === null ? [
    p("**3.1.** No security deposit is required under this agreement."),
    p("สัญญาฉบับนี้ไม่มีการเรียกเก็บเงินประกันสัญญา"),
    p("**3.2.** This agreement shall be legally valid only when the Lessor has received the first payment of the rent under Clause 2 from the Lessee completely and correctly."),
    p("สัญญาฉบับนี้จะสมบูรณ์ต่อเมื่อ ผู้ให้เช่า ได้รับเงินค่าเช่าตามข้อ 2 จาก ผู้เช่า อย่างครบถ้วนเรียบร้อยแล้ว"),
    ] : [
    p(`**3.1.** Upon the execution of this agreement the Lessee deposits with the Lessor Baht **${baht(deposit)}** ${sumEn(deposit)} hereinafter referred to as "Security Deposit".`),
    p(`ในวันที่เซ็นสัญญาฉบับนี้ ผู้เช่า ได้ชำระเงินให้แก่ ผู้ให้เช่า เป็นจำนวน **${baht(deposit)} บาท** ${sumTh(deposit)} ต่อไปนี้เรียกว่า “เงินประกันสัญญา”`),
    p("The Security Deposit shall be held by the Lessor throughout the term of this agreement, without bearing any interest, as a security for any damage or loss the Lessor may suffer by the breach or non-performance or non-observance of any of the covenants on the part of the Lessee herein contained."),
    p("ซึ่งเงินจำนวนดังกล่าว ผู้ให้เช่า จะเก็บไว้ตลอดอายุของสัญญาโดยไม่มีดอกเบี้ยใดๆ เพื่อเป็นประกันความเสียหายที่อาจจะเกิดขึ้นแก่ ทรัพย์สิน ที่อยู่ในความรับผิดชอบของ ผู้เช่า และ หรือบริวารของ ผู้เช่า และเพื่อเป็นหลักประกันแก่ความเสียหายที่อาจเกิดขึ้นในกรณีที่ ผู้เช่า ละเมิดข้อตกลงที่ระบุไว้ในสัญญาฉบับนี้"),
    p("**3.2.** The inspection and evaluation of damages shall occur only after the premises are fully vacated and cleared of all personal belongings."),
    p("การตรวจสอบและประเมินความเสียหายจะเกิดขึ้นหลังจากที่ผู้เช่าขนย้ายทรัพย์สินส่วนตัวออกและย้ายออกจากทรัพย์สินโดยสมบูรณ์แล้วเท่านั้น"),
    p("The security deposit shall be returned immediately after inspection, minus any damages or other indebtedness in arrears."),
    p("ผู้ให้เช่าจะชำระคืนเงินประกันสัญญาทันทีหลังจากได้ตรวจสอบเสร็จสิ้น โดยหักหนี้ค้างชำระหรือค่าความเสียหายใดๆ ที่เกินกว่าการใช้งานตามปกติ"),
    p("**3.3.** The Security Deposit is not and shall not be a prepayment of any rental nor shall it be raised by the Lessee as a reason or excuse to not paying the rent as stipulated in this agreement."),
    p("เงินประกันสัญญา ไม่สามารถนำมาชำระแทนค่าเช่า และ ผู้เช่า ไม่สามารถนำมาเป็นข้ออ้างในการไม่ชำระค่าเช่าได้"),
    p("**3.4.** This agreement shall be legally valid only when the Lessor has received the first payment of the rent under Clause 2 and The Security Deposit under Clause 3.1 from the Lessee completely and correctly."),
    p("สัญญาฉบับนี้จะสมบูรณ์ต่อเมื่อ ผู้ให้เช่า ได้รับเงินค่าเช่าตามข้อ 2 และ เงินประกันสัญญา ตามข้อ 3.1 จาก ผู้เช่า อย่างครบถ้วนเรียบร้อยแล้ว"),
    ]),

    h("4. LESSEE'S COVENANTS / ข้อตกลงและข้อปฏิบัติของผู้เช่า"),
    p("The Lessee hereby covenants with the Lessor as follows: ผู้เช่า สัญญาว่าจะปฏิบัติตามข้อตกลงดังนี้"),
    p("**4.1.** To punctually pay the rents and other sums at the time and in the manner stipulated in this agreement during the lease term;"),
    p("ชำระค่าเช่าค่าสาธารณูปโภคอื่นๆให้ครบถ้วนตรงตามวันที่ระบุไว้ในสัญญาฉบับนี้ ตลอดอายุสัญญา"),
    p("**4.2.** To observe and comply with the terms and conditions stipulated in this agreement, including rules, regulations or notifications which are prescribed or may be prescribed by the Juristic Person of Condominium or the Lessor concerning the use of the Premises and the building;"),
    p("ปฏิบัติตามข้อตกลงที่ระบุไว้ในสัญญาฉบับนี้ตลอดจนข้อกำหนดของนิติบุคคลของโครงการ ซึ่งเกี่ยวข้องกับ การใช้อาคารและ ทรัพย์สิน"),
    p("**4.3.** To keep all floors, floor covering, walls, ceilings, windows, window treatment, doors, furniture, domestic appliances, and all fixtures and fittings in or on the Premises in the same condition but allowing for the normal wear and tear for the use during the term of this agreement;"),
    p("ดูแลรักษาส่วนประกอบของ ทรัพย์สิน อันประกอบด้วย พื้น ผนัง เพดาน หน้าต่าง ประตู เฟอร์นิเจอร์ และอุปกรณ์ไฟฟ้า รวมทั้งส่วนที่ยึดติดอยู่กับ ทรัพย์สิน ให้อยู่ในสภาพเรียบร้อย ปราศจากความเสียหาย ยกเว้นความเสียหายที่เกิดขึ้นจากการใช้งานปกติ"),
    p("**4.4.** To punctually pay all invoices for electricity, water, gas and telephone and any other bills (if any) present during the lease term for which the Lessee is responsible. Non payment of such bills shall be considered a breach of the lease agreement;"),
    p("ชำระค่าสาธารณูปโภค อันได้แก่ ค่าไฟฟ้า ค่าน้ำประปา ค่าแก๊ส ค่าโทรศัพท์ และอื่นๆให้ครบถ้วนตรงตามกำหนด การละเลยไม่ชำระค่าสาธารณูปโภคดังกล่าวสามารถถือเป็นการละเมิดสัญญาฉบับนี้ได้"),
    p("**4.5.** To permit the Lessor or his agent to enter the Premises for a purpose of inspection at all reasonable times during daylight hours with prior notice from the Lessor;"),
    p("อนุญาตให้ ผู้ให้เช่า หรือตัวแทนเข้าตรวจสภาพ ทรัพย์สิน ในเวลากลางวัน โดยต้องทำการแจ้งล่วงหน้าและผู้เช่าต้องอยู่ในห้องด้วยเสมอ หากมีการตรวจสภาพ ทรัพย์สิน"),
    p("**4.6.** To permit the Lessor or his agent to show the Premises to prospective tenants or purchasers at reasonable times with prior notice from the Lessor during the 30 days before the expiration of this agreement;"),
    p("ก่อนสิ้นสุดสัญญาเช่า 30 วัน ผู้เช่า อนุญาตให้ ผู้ให้เช่า หรือตัวแทน เปิดให้ชม ทรัพย์สิน แก่ผู้จะเช่าหรือผู้ จะซื้อรายอื่น โดยต้องทำการแจ้งล่วงหน้า"),
    p("**4.7.** Not to make any addition, modification or alteration to any part of the Premises without prior written consent from the Lessor."),
    p("ไม่ต่อเติม ดัดแปลง หรือเปลี่ยนแปลง ส่วนหนึ่งส่วนใดของ ทรัพย์สิน โดยไม่ได้รับความยินยอมจาก ผู้ให้เช่า เป็นลายลักษณ์อักษร"),
    p("In the event that the Lessee has made any addition, modification or alteration to any part of the Premises without the Lessor's consent, the Lessee shall be responsible for any damage resulting from such actions."),
    p("หาก ผู้เช่า กระทำการฝ่าฝืน ผู้เช่า จะต้องรับผิดชอบต่อความเสียหายที่เกิดขึ้นจากการกระทำดังกล่าว"),
    p("**4.8.** In any event, both parties agree that everything once fixed to the Premises shall become fixtures of the Premises and the ownership thereof shall be transferred to the Lessor when this lease is expired;"),
    p("ในกรณีหากมีสิ่งต่อเติม ดัดแปลงใดๆได้ทำการยึดติดกับ ทรัพย์สิน ให้ถือว่าเป็นส่วนหนึ่งของ ทรัพย์สิน และให้ ถือเป็นกรรมสิทธิ์ของ ผู้ให้เช่า เมื่อสัญญาเช่าสิ้นสุดลง"),
    p("**4.9.** Not to use nor permit to use the Premises or any part thereof for any illegal or immoral purpose;"),
    p("ไม่นำส่วนหนึ่งส่วนใดหรือทุกส่วนของ ทรัพย์สิน ไปใช้เพื่อวัตถุประสงค์ที่ผิดต่อศีลธรรมอันดีงามหรือผิดกฎหมาย"),
    p("**4.10.** Not to assign any right hereunder nor sublet the Premises or any part thereof without prior written consent from the Lessor;"),
    p("ไม่ปล่อยเช่าช่วง ทรัพย์สิน หรือถ่ายโอนสิทธิตามที่ระบุไว้ในสัญญาฉบับนี้ให้แก่ผู้อื่น โดยไม่ได้รับความยินยอม จาก ผู้ให้เช่า เป็นลายลักษณ์อักษร"),
    p("**4.11.** Not to do nor permit to be done on the Premises anything which may be a nuisance or interference with the enjoyment of the neighbors or neighbor premises;"),
    p("ผู้เช่า ต้องไม่กระทำการอันใดที่ก่อให้เกิดความไม่สงบ ก่อกวน หรือล่วงละเมิดใดๆแก่ผู้ที่พักอาศัยในบริเวณใกล้เคียง"),
    p("**4.12.** To notify the Lessor or his agent of any damage or defect at the Premises as soon as possible and no later than 7 days of the occurrence of such damage or defect;"),
    p("แจ้งความเสียหาย ความบกพร่องที่เกิดขึ้นกับ ทรัพย์สิน ให้กับ ผู้ให้เช่า ทราบในทันทีที่พบความเสียหาย และต้องไม่เกินกว่า 7 วัน นับจากวันที่เกิดความเสียหาย"),
    p("**4.13.** To make good any damage to the Premises caused by the negligence or misconduct of the Lessee, the family or servants;"),
    p("หากความเสียหายที่เกิดขึ้นกับ ทรัพย์สิน เป็นเหตุจาก ผู้เช่า หรือบริวารของ ผู้เช่า ผู้เช่า จะต้องทำการซ่อมแซมความเสียหายเพื่อให้ ทรัพย์สิน อยู่ในสภาพใช้งานได้เหมือนเดิม"),
    p("**4.14.** To return all the keys of the Premises to the Lessor and clean up at the expiry date or termination date of this agreement;"),
    p("ส่งมอบกุญแจทั้งหมดที่เกี่ยวข้องกับ ทรัพย์สิน ให้แก่ ผู้ให้เช่า และทำความสะอาดทรัพย์สินให้เรียบร้อย ในวันที่ สัญญาเช่าสิ้นสุดลง"),
    p("**4.16.** The lessee must bear all the tax expenses incurred due to the rental. ผู้เช่าจะเป็นผู้รับผิดชอบชำระ ภาษีที่เกิดจากการเช่าทั้งหมด"),

    h("5. LESSOR'S COVENANTS / ข้อตกลงและข้อปฏิบัติของผู้ให้เช่า", 23, 15),
    p("The Lessor hereby covenants with the Lessee as follows: ผู้ให้เช่า สัญญาว่าจะปฏิบัติตามข้อตกลงดังนี้"),
    p("**5.1.** The Lessor warrants and guarantees that the Lessor has the absolute right to let the Premises;"),
    p("ผู้ให้เช่า รับประกันว่าเป็นผู้มีอำนาจปล่อยให้เช่า ทรัพย์สิน โดยถูกต้อง"),
    p("**5.2.** That the Lessee, duly paying the rent, observing and performing several covenants herein contained, shall peacefully hold and enjoy the Premises during the tenure of this agreement and any extension thereof, without any interruption or impairment whatsoever by the Lessor or his agent;"),
    p("หาก ผู้เช่า ชำระค่าเช่าและปฏิบัติตามข้อตกลงในสัญญาฉบับนี้อย่างครบถ้วน ผู้ให้เช่า จะไม่กระทำการใดๆที่เป็นการก่อให้เกิดความไม่สงบ หรือล่วงละเมิดใดๆแก่ ผู้เช่า ตลอดอายุสัญญา"),
    p("**5.3.** To be responsible for maintaining the Premises in good and usable condition and promptly make all repairs upon being notified by the Lessee."),
    p("ผู้ให้เช่า ต้องบำรุงรักษา ทรัพย์สิน ให้อยู่ในสภาพพักอาศัย และใช้งานได้ตามปกติ รวมทั้งต้องซ่อมแซมส่วนที่ เสียหายที่ไม่ได้เกิดจากการใช้งาน ทรัพย์สิน ผิดลักษณะ โดยทันทีที่ได้รับแจ้ง"),

    h("6. TERMINATION OF AGREEMENT / การบอกเลิกสัญญา", 22, 22),
    p("**6.1.** Without fault claim by the Lessee, the Lessor shall be entitled to terminate this agreement in the event of the occurrence of any of the following event:"),
    p("ผู้ให้เช่า สามารถบอกเลิกสัญญาฉบับนี้ได้ โดยผู้เช่า ไม่มีสิทธิโต้แย้ง หากเกิดเหตุการณ์ดังต่อไปนี้"),
    p("**a.** The Lessee defaults in any payments required to be made hereunder;"),
    p("ผู้เช่า ไม่ชำระค่าเช่าหรือค่าใช้จ่ายอื่นๆ ให้ครบถ้วน ตรงตามเวลาที่ระบุไว้ในสัญญาฉบับนี้"),
    p("**b.** The Lessee violates, or does not observe or comply with the terms and condition hereunder;"),
    p("ผู้เช่า ฝ่าฝืนหรือไม่ปฏิบัติตามข้อตกลงข้อหนึ่งข้อใดที่ระบุไว้ในสัญญาฉบับนี้"),
    p("**c.** The Lessee is adjudicated under receivership in the bankruptcy case;"),
    p("ผู้เช่า เป็นบุคคลล้มละลายตามกฎหมาย"),
    p("**d.** All or part of the Condominium Building is condemned or appropriated or is damaged by fire or by any other causes or is subject to any legal restriction or direction imposed by any government authority;"),
    p("หากส่วนหนึ่งส่วนใด หรือทุกส่วนของ ทรัพย์สิน ไม่สามารถใช้พักอาศัยได้ อันเนื่องจาก อัคคีภัย คำสั่งทางกฎหมาย หรือการจัดสรรเขตของทางรัฐบาล"),
    { kind: "tight", text: "**6.2.** It is expressly agreed that in the event of occurrence of any of the events under Clause 6.1 hereof, the Lessor may terminate this agreement by giving a 15 days written termination notice to the Lessee by post to the address described at the beginning of this agreement or to the Lessee at the Premises." },
    p("หากเกิดเหตุการณ์ใดเหตุการณ์หนึ่งตามที่ระบุไว้ในข้อ 6.1 ผู้ให้เช่า สามารถบอกเลิกสัญญา โดยแจ้งเป็นลาย ลักษณ์อักษรแก่ ผู้เช่า ล่วงหน้าไม่น้อยกว่า 15 วัน"),
    p(deposit === null
      ? "**6.3.** In the event that the Lessor is entitled to terminate this agreement under Clause 6.1 (a), (b) or (c), the Lessor shall also have the right to forfeit any rent paid by the Lessee and the Lessor shall be in addition to the right to demand for compensation for any damages or losses suffered by the Lessor."
      : "**6.3.** In the event that the Lessor is entitled to terminate this agreement under Clause 6.1 (a), (b) or (c), the Lessor shall also have the right to forfeit the Security Deposit specified under Clause 3.1 hereof, together with any rent paid by the Lessee and the Lessor shall be in addition to the right to demand for compensation for any damages or losses suffered by the Lessor."),
    p(deposit === null
      ? "หากการบอกเลิกสัญญาเกิดขึ้นจากเหตุการณ์ในข้อ 6.1 (a), (b) หรือ (c) ผู้ให้เช่า มีสิทธิริบค่าเช่าที่รับชำระไว้แล้ว ทั้งยังสามารถเรียกร้องค่าเสียหายที่อาจเกิดขึ้นได้"
      : "หากการบอกเลิกสัญญาเกิดขึ้นจากเหตุการณ์ในข้อ 6.1 (a), (b) หรือ (c) ผู้ให้เช่า มีสิทธิริบ เงินประกันสัญญา ที่ ระบุไว้ในข้อ 3.1 รวมทั้งค่าเช่าที่รับชำระไว้แล้ว ทั้งยังสามารถเรียกร้องค่าเสียหายที่อาจเกิดขึ้นได้"),
    p(deposit === null
      ? "**6.4.** In the event that the Lessor is entitled to terminate this agreement under Clause 6.1 (d), either party shall have no right to demand for damages from the other party."
      : "**6.4.** In the event that the Lessor is entitled to terminate this agreement under Clause 6.1 (d), either party shall have no right to demand for damages from the other party and the Lessor shall return the Security Deposit after the deduction of any other sum(s) to the Lessee within 30 days."),
    p(deposit === null
      ? "หากการบอกเลิกสัญญาเกิดขึ้นจากเหตุการณ์ในข้อ 6.1 (d) ทั้งสองฝ่ายไม่มีสิทธิเรียกร้องค่าเสียหายใดๆ จากอีก ฝ่ายหนึ่งได้"
      : "หากการบอกเลิกสัญญาเกิดขึ้นจากเหตุการณ์ในข้อ 6.1 (d) ทั้งสองฝ่ายไม่มีสิทธิเรียกร้องค่าเสียหายใดๆ จากอีก ฝ่ายหนึ่งได้ และ ผู้ให้เช่า ต้องคืน เงินประกันสัญญา ภายใน 30 วัน"),
    p("**6.5.** Upon giving the 30 days notice prior to the expiry or termination of this agreement, the Lessee shall grant the Lessor access to the premises upon a 24 hour notice in order that the Lessor may show the premises to prospective new tenants or buyer."),
    p("ในระหว่างระยะเวลา 30 วันก่อนวันสิ้นสุดสัญญา ผู้เช่า ยินยอมให้ ผู้ให้เช่า นำ ผู้จะเช่า หรือ ผู้จะซื้อ รายใหม่เข้าชม ทรัพย์สิน ได้โดยแจ้งล่วงหน้าเป็นเวลาไม่น้อยกว่า 24 ชั่วโมง"),
    p(`**6.6.** The Lessee may terminate at any time prior to ${dayEn(f.end)}, provided the premises are vacated by that date.`),
    p(`ผู้เช่าอาจบอกเลิกสัญญาเมื่อใดก็ได้ก่อนวันที่ ${dayTh(f.end)} โดยมีเงื่อนไขว่าจะต้องย้ายออกจากทรัพย์สินภายในวันดังกล่าว`),
    p("The Lessee shall provide at least **30 days’ prior written notice** before vacating the premises."),
    p("ทั้งนี้ ผู้เช่าจะต้องแจ้งให้ผู้ให้เช่าทราบล่วงหน้าเป็นลายลักษณ์อักษรอย่างน้อย **30 วัน** ก่อนการย้ายออกจากทรัพย์สิน"),

    h("7. PROVISIONS CONCERNING THE VACATING FROM THE PREMISES", undefined, 8),
    p("**ข้อตกลงเรื่องการย้ายออกจากทรัพย์สิน**"),
    p("**7.1.** On the expiry date or termination date, the Lessee shall vacate from the Premises and shall deliver the Premises to the Lessor by removing all properties belong to the Lessee. The Lessee expressly agrees not to demand for any compensation or expenses concerning with the vacation."),
    p("ในวันที่ครบกำหนดสัญญาเช่า ผู้เช่า จะต้องย้ายและขนย้ายทรัพย์สินที่เป็นของ ผู้เช่า ออกจาก ทรัพย์สิน และส่ง มอบ ทรัพย์สิน คืนแก่ ผู้ให้เช่า และ ผู้เช่า ไม่มีสิทธิเรียกร้องค่าขนย้ายใดๆจาก ผู้ให้เช่า"),
    p("**7.2.** If the Lessee fails to accomplish clause 7.1, the Lessee agrees that the ownership in all properties left in the Premises shall be transferred to the Lessor immediately, and the Lessor shall have the absolute right to do anything with these properties."),
    p("หาก ผู้เช่า ไม่สามารถทำตามข้อตกลงที่ระบุไว้ข้อ 7.1 แล้ว ให้ถือว่าทรัพย์สินของ ผู้เช่า ที่ยังคงอยู่ภายใน ทรัพย์สิน ตกเป็นกรรมสิทธิ์ของ ผู้ให้เช่า และ ผู้ให้เช่า มีสิทธิที่จะดำเนินการใดๆกับทรัพย์สินดังกล่าวได้"),
    p("In this connection, the Lessee undertakes to fully indemnify the Lessor against all costs, losses and damages the Lessor may suffer if any such properties have not been transferred to the Lessor."),
    p("ผู้เช่า จะต้องรับผิดชอบต่อค่าใช้จ่าย หรือความเสียหายใดๆ ที่ ผู้ให้เช่า อาจได้รับหากทรัพย์สินดังกล่าว ไม่ได้รับการโอนกรรมสิทธิ์"),
    p(month
      ? "The Lessee shall pay the rent to the Lessor equal to half of the monthly rent if the Lessee accomplish Clause 7.1 within 15 days after the expiry date and equal to the monthly rent if after 15 days and within 30 days, including a penalty in the amount of Baht **1,000.-** (One thousand Baht only) per day commencing from the expiry date."
      : "The Lessee shall pay the daily rent to the Lessor for each day of delay after the expiry date, including a penalty in the amount of Baht **1,000.-** (One thousand Baht only) per day commencing from the expiry date."),
    p("ผู้เช่า ต้องชำระค่าเช่าเพิ่มตามระยะเวลาที่ล่าช้า รวมทั้งชำระค่าปรับให้แก่ ผู้ให้เช่า จำนวนวันละ **1,000.- บาท** (หนึ่งพันบาทถ้วน) นับจากวันที่หมดสัญญา"),
    p(deposit === null
      ? "**7.3.** The lessee must clean all property properly before returning the premises; if not, the lessor has rights to charge the lessee **1,000 baht**."
      : "**7.3.** The lessee must clean all property properly before returning the premises; if not, the lessor has rights to deduct **1,000 baht** from the deposit."),
    p(deposit === null
      ? "ผู้เช่าต้องทำความสะอาดทรัพย์สินให้เรียบร้อย ก่อนส่งมอบคืนให้ ผู้ให้เช่า หากไม่ทำ ผู้เช่ายินดีให้ ผู้ให้เช่าเรียกเก็บ เงินจำนวน **1,000 บาท**"
      : "ผู้เช่าต้องทำความสะอาดทรัพย์สินให้เรียบร้อย ก่อนส่งมอบคืนให้ ผู้ให้เช่า หากไม่ทำ ผู้เช่ายินดีให้ ผู้ให้เช่าหัก เงินจำนวน **1,000 บาท** จากเงินประกัน"),

    { kind: "h", text: "8. APPLICABLE LAW / การบังคับใช้", page: true },
    p("This agreement shall be governed by the laws of Thailand. สัญญาฉบับอยู่ภายใต้กฎหมายของรัฐบาลไทย"),

    h("9. MISCELLANEOUS / อื่นๆ"),
    p("**9.1.** The acceptance of rent by the Lessor shall not be deemed to operate as a waiver by the Lessor to proceed against the Lessee in the event of a breach by the Lessee of any of its covenants, restrictions, stipulations and conditions herein contained."),
    p("การที่ ผู้ให้เช่า รับชำระค่าเช่าไม่ได้ถือเป็นข้อยกเว้นไม่ให้ ผู้ให้เช่า ดำเนินการใดๆกับ ผู้เช่า หากมีการละเมิด ข้อตกลงข้อหนึ่งข้อใดที่ระบุไว้ในสัญญาฉบับนี้"),
    p("**9.2.** If any terms and conditions of this agreement become void or unenforceable under the laws, both parties hereto agree that the other terms and conditions hereof shall remain in full force in accordance with the intention of both parties."),
    p("หากข้อหนึ่งข้อใดของสัญญาฉบับนี้ไม่สามารถใช้บังคับได้ทางกฎหมาย ให้ถือว่าข้อตกลงที่ เหลืออยู่ยังคงมีผลบังคับใช้ต่อไปจนครบอายุสัญญา"),
    p(`This agreement is made in duplicates with identical contents, one of which is retained by the Lessor and the other one by the Lessee. Both parties having thoroughly read and understood the contents hereof and finding them in full accordance with their intention. Therefore, in witness hereof, both parties have hereunder affixed their signature ${f.witness ? "in the presence of witness " : ""}on the date and at the place first above written.`),
    p(`สัญญาฉบับนี้ทำขึ้น 2 ฉบับ มีข้อความตรงกัน ผู้ให้เช่า และ ผู้เช่า ถือไว้คนละฉบับ ทั้งสองฝ่ายได้อ่านและเห็นว่า ถูกต้องตามวัตถุประสงค์ของทั้ง 2 ฝ่าย จึงลงลายมือชื่อไว้${f.witness ? "ต่อหน้าพยาน" : ""}`),
    ...people.map((x): Block => ({ kind: "sign", role: "Lessee / ผู้เช่า", name: x.name })),
    { kind: "sign", role: "Lessor / ผู้ให้เช่า", name: l.lessorEn },
    ...(f.witness ? [{ kind: "sign", role: "Witness / พยาน", name: f.witness } as Block] : []),
    {
      kind: "list",
      title: "**บันทึกแนบท้ายสัญญาเช่า (List Attached)**",
      head: ["ลำดับ (No.)", "รายการทรัพย์สิน (Items)", "มี (Yes)", "จำนวน (Qty)", "หมายเหตุ (Remarks)"].map((x) => `**${x}**`),
      rows: LIST,
    },
  ];
}

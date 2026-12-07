VS Chem KPI App - วิธีติดตั้ง (ล็อกอินด้วย รหัสพนักงาน + PIN)
A) Google Sheet ใหม่ (ฐานข้อมูล KPI)
   1) สร้าง Google Sheet ใหม่ > Extensions > Apps Script > วางโค้ดจาก Code.gs ทั้งไฟล์
   2) แก้ TOKEN เป็นรหัสลับของคุณ > Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone)
   3) คัดลอก URL ที่ลงท้าย /exec   (ถ้าเคย Deploy เวอร์ชันเก่าแล้ว ให้ Manage deployments > New version)
B) ส่งข้อมูลและออก PIN จากแอปใบงาน (เพิ่มหัวข้อ KPI และ Target ได้เองในการ์ดเดียวกัน)
   แอปใบงาน > Admin > การ์ด "KPI พนักงาน" ใส่ URL และ TOKEN > บันทึกการเชื่อมต่อ > ตั้งเป้าหมาย
   > "ส่งข้อมูลไป KPI App" > "สร้าง PIN ให้ทุกคนที่ยังไม่มี" (ดาวน์โหลดรายการ PIN แล้วแจ้งพนักงานแต่ละคน)
C) ขึ้น GitHub Pages
   อัปโหลด index.html, manifest.webmanifest, sw.js, โฟลเดอร์ icons ไปที่รากของ repo > Settings > Pages
   เปิดลิงก์ > หน้าล็อกอิน "ตั้งค่า Google Sheet" ใส่ URL (หรือแก้ const KPI_API ใน index.html)
D) พนักงานล็อกอินด้วยรหัสพนักงาน + PIN เริ่มต้น แล้วระบบบังคับตั้ง PIN ส่วนตัวใหม่ (ตัวเลข 4-8 หลัก)
   ลืม PIN: Admin กด "สร้าง/รีเซ็ต PIN" ในแอปใบงาน
ความปลอดภัย: Sheet เก็บเฉพาะค่าแฮช SHA-256 + salt ของ PIN, ใส่ผิด 5 ครั้งล็อก 15 นาที, ระบบคืนเฉพาะข้อมูลของรหัสที่ล็อกอินผ่าน

หัวข้อ KPI: Admin เพิ่มหัวข้อเองได้ (กรอกผลรายเดือนเอง หรือดึงจากใบงาน: จำนวนใบงาน/คืนค้างคืน/ค่าน้ำมัน) กำหนดเป้าหมาย ทิศทาง (ยิ่งมาก/ยิ่งน้อยยิ่งดี) และเลือกซ่อนหัวข้อมาตรฐานได้
หลังแก้ไขทุกครั้ง กด "ส่งข้อมูลไป KPI App" อีกครั้ง

KPI Scorecard แผนก: แอปใบงาน > Admin > การ์ด "KPI Scorecard แผนก" กด "โหลดตาราง Transportation (ตั้งต้น)" แล้วแก้ได้
  - กรอกผลรายเดือน (Perfect Order, On-time, ต้นทุน/หน่วย, ข้อร้องเรียน, อุบัติเหตุ) ส่วน KM/L คำนวณจากใบงานเอง
  - กด "ส่งข้อมูลไป KPI App" แล้วพนักงานดูได้ที่แท็บ "KPI แผนก (Scorecard)" และผู้บริหารดูได้ใน Dashboard ผู้บริหาร
  - ถ้า Deploy Code.gs ไว้แล้ว ต้องวางโค้ดใหม่และ Manage deployments > New version

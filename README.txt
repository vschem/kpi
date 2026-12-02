VS Chem KPI App - วิธีติดตั้ง
A) Google Sheet ใหม่ (ฐานข้อมูล KPI)
   1) สร้าง Google Sheet ใหม่ > Extensions > Apps Script > วางโค้ดจาก Code.gs ทั้งไฟล์
   2) แก้ TOKEN เป็นรหัสลับของคุณ > Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone)
   3) คัดลอก URL ที่ลงท้าย /exec
B) ส่งข้อมูลจากแอปใบงาน
   แอปใบงาน > Admin > การ์ด "KPI พนักงาน" ใส่ URL และ TOKEN > ตั้งเป้าหมาย > กด "ส่งข้อมูลไป KPI App"
C) ขึ้น GitHub Pages
   อัปโหลด index.html, manifest.webmanifest, sw.js, โฟลเดอร์ icons ไปที่รากของ repo > Settings > Pages
   เปิดลิงก์ > หน้าล็อกอิน "ตั้งค่า Google Sheet" ใส่ URL (หรือแก้ const KPI_API ใน index.html)
D) พนักงานล็อกอินด้วยรหัสพนักงาน (ตามตารางพนักงานในแอปใบงาน)

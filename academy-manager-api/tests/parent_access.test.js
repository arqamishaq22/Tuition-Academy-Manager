import "./test-env.js";
import app from "../src/app.js";
import { testConnection, query, pool } from "../src/config/db.js";
import { createStudent } from "../src/services/student.service.js";

async function runTests() {
  console.log("============================================================");
  console.log("🧪 PARENT ACCESS & RBAC SECURITY TEST SUITE");
  console.log("============================================================");

  await testConnection();
  console.log("✓ Database connected successfully.");

  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}/api/v1`;
  console.log(`✓ Test server running on port ${port}`);

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (!condition) {
      console.error(`  ❌ FAILED: ${message}`);
      failed++;
      throw new Error(message);
    } else {
      console.log(`  ✓ PASSED: ${message}`);
      passed++;
    }
  }

  try {
    // -------------------------------------------------------------
    // Helper: Login Parent
    // -------------------------------------------------------------
    async function loginParent(phone, password = "Demo@1234") {
      const res = await fetch(`${baseUrl}/auth/parent-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, password }),
      });
      const data = await res.json();
      if (!data.data?.accessToken) {
        throw new Error(`Failed to login parent ${phone}: ${JSON.stringify(data)}`);
      }
      return data.data.accessToken;
    }

    // -------------------------------------------------------------
    // Helper: Login Owner
    // -------------------------------------------------------------
    async function loginOwner() {
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "owner@demo.com", password: "Demo@1234" }),
      });
      const data = await res.json();
      return data.data.accessToken;
    }

    console.log("\n[1] Testing Parent Logins (P1, P2, P3)...");
    const p1Token = await loginParent("0300-1110001");
    assert(!!p1Token, "P1 (Tariq) logged in successfully via phone 0300-1110001");

    const p2Token = await loginParent("0300-1110002");
    assert(!!p2Token, "P2 (Muhammad Asif) logged in successfully via phone 0300-1110002");

    const p3Token = await loginParent("0300-1110003");
    assert(!!p3Token, "P3 (Abdul Rehman) logged in successfully via phone 0300-1110003");

    // -------------------------------------------------------------
    // Test 2: P1 gets EXACTLY 1 child
    // -------------------------------------------------------------
    console.log("\n[2] Testing GET /parent/children for P1 (1 child expected)...");
    const p1ChildrenRes = await fetch(`${baseUrl}/parent/children`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    const p1ChildrenData = await p1ChildrenRes.json();
    assert(p1ChildrenRes.status === 200, "P1 GET /parent/children returns 200 OK");
    const p1Kids = p1ChildrenData.data;
    assert(Array.isArray(p1Kids) && p1Kids.length === 1, `P1 has exactly 1 child (Found: ${p1Kids.length})`);
    assert(p1Kids[0].id === 1, `P1 child is Student ID 1 (${p1Kids[0].name})`);

    // -------------------------------------------------------------
    // Test 3: P2 gets EXACTLY 2 children
    // -------------------------------------------------------------
    console.log("\n[3] Testing GET /parent/children for P2 (2 children expected)...");
    const p2ChildrenRes = await fetch(`${baseUrl}/parent/children`, {
      headers: { Authorization: `Bearer ${p2Token}` },
    });
    const p2ChildrenData = await p2ChildrenRes.json();
    assert(p2ChildrenRes.status === 200, "P2 GET /parent/children returns 200 OK");
    const p2Kids = p2ChildrenData.data;
    assert(Array.isArray(p2Kids) && p2Kids.length === 2, `P2 has exactly 2 children (Found: ${p2Kids.length})`);
    const p2Ids = p2Kids.map((k) => k.id).sort((a, b) => a - b);
    assert(p2Ids[0] === 2 && p2Ids[1] === 7, `P2 children are Student IDs [2, 7] (Found: [${p2Ids.join(", ")}])`);

    // -------------------------------------------------------------
    // Test 4: P3 gets EXACTLY 3 children
    // -------------------------------------------------------------
    console.log("\n[4] Testing GET /parent/children for P3 (3 children expected)...");
    const p3ChildrenRes = await fetch(`${baseUrl}/parent/children`, {
      headers: { Authorization: `Bearer ${p3Token}` },
    });
    const p3ChildrenData = await p3ChildrenRes.json();
    assert(p3ChildrenRes.status === 200, "P3 GET /parent/children returns 200 OK");
    const p3Kids = p3ChildrenData.data;
    assert(Array.isArray(p3Kids) && p3Kids.length === 3, `P3 has exactly 3 children (Found: ${p3Kids.length})`);
    const p3Ids = p3Kids.map((k) => k.id).sort((a, b) => a - b);
    assert(p3Ids[0] === 4 && p3Ids[1] === 14 && p3Ids[2] === 24, `P3 children are Student IDs [4, 14, 24] (Found: [${p3Ids.join(", ")}])`);

    // -------------------------------------------------------------
    // Test 5: P1 requesting own child (Student 1) works (200 OK)
    // -------------------------------------------------------------
    console.log("\n[5] Testing P1 accessing their own child (Student 1)...");
    const p1OwnSummaryRes = await fetch(`${baseUrl}/parent/children/1/summary`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    assert(p1OwnSummaryRes.status === 200, "P1 GET /parent/children/1/summary returns 200 OK");

    const p1OwnAttendanceRes = await fetch(`${baseUrl}/parent/children/1/attendance?month=10&year=2026`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    assert(p1OwnAttendanceRes.status === 200, "P1 GET /parent/children/1/attendance returns 200 OK");

    const p1OwnFeesRes = await fetch(`${baseUrl}/parent/children/1/fees`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    assert(p1OwnFeesRes.status === 200, "P1 GET /parent/children/1/fees returns 200 OK");

    const p1OwnResultsRes = await fetch(`${baseUrl}/parent/children/1/results`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    assert(p1OwnResultsRes.status === 200, "P1 GET /parent/children/1/results returns 200 OK");

    // -------------------------------------------------------------
    // Test 6: Cross-Parent Child ID Access Returns 404 (NOT 403)
    // Prevents ID enumeration attacks
    // -------------------------------------------------------------
    console.log("\n[6] Testing P1 requesting P2's child (Student 2) -> Must return 404 Not Found...");
    
    // a) Summary endpoint
    const p1RequestP2Summary = await fetch(`${baseUrl}/parent/children/2/summary`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    assert(p1RequestP2Summary.status === 404, `P1 accessing /parent/children/2/summary returns 404 Not Found (got ${p1RequestP2Summary.status})`);

    // b) Attendance endpoint
    const p1RequestP2Att = await fetch(`${baseUrl}/parent/children/2/attendance?month=10&year=2026`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    assert(p1RequestP2Att.status === 404, `P1 accessing /parent/children/2/attendance returns 404 Not Found (got ${p1RequestP2Att.status})`);

    // c) Fees endpoint
    const p1RequestP2Fees = await fetch(`${baseUrl}/parent/children/2/fees`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    assert(p1RequestP2Fees.status === 404, `P1 accessing /parent/children/2/fees returns 404 Not Found (got ${p1RequestP2Fees.status})`);

    // d) Results endpoint
    const p1RequestP2Results = await fetch(`${baseUrl}/parent/children/2/results`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    assert(p1RequestP2Results.status === 404, `P1 accessing /parent/children/2/results returns 404 Not Found (got ${p1RequestP2Results.status})`);

    // e) Report card endpoint
    const p1RequestP2ReportCard = await fetch(`${baseUrl}/parent/children/2/results/1/report-card`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    assert(p1RequestP2ReportCard.status === 404, `P1 accessing /parent/children/2/results/1/report-card returns 404 Not Found (got ${p1RequestP2ReportCard.status})`);

    // f) P2 requesting P3's child (Student 4) -> 404
    const p2RequestP3Summary = await fetch(`${baseUrl}/parent/children/4/summary`, {
      headers: { Authorization: `Bearer ${p2Token}` },
    });
    assert(p2RequestP3Summary.status === 404, `P2 accessing /parent/children/4/summary returns 404 Not Found (got ${p2RequestP3Summary.status})`);

    // -------------------------------------------------------------
    // Test 7: Parent gets 403 Forbidden on Staff/Owner/Admin Routes
    // -------------------------------------------------------------
    console.log("\n[7] Testing Parent access to Staff/Owner/Admin Endpoints (Must return 403 Forbidden)...");
    
    // a) GET /students
    const parentStudentsRes = await fetch(`${baseUrl}/students`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    assert(parentStudentsRes.status === 403, `Parent GET /students returns 403 Forbidden (got ${parentStudentsRes.status})`);

    // b) GET /fees
    const parentFeesRes = await fetch(`${baseUrl}/fees`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    assert(parentFeesRes.status === 403, `Parent GET /fees returns 403 Forbidden (got ${parentFeesRes.status})`);

    // c) GET /classes
    const parentClassesRes = await fetch(`${baseUrl}/classes`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    assert(parentClassesRes.status === 403, `Parent GET /classes returns 403 Forbidden (got ${parentClassesRes.status})`);

    // d) GET /exams
    const parentExamsRes = await fetch(`${baseUrl}/exams`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    assert(parentExamsRes.status === 403, `Parent GET /exams returns 403 Forbidden (got ${parentExamsRes.status})`);

    // e) GET /dashboard/overview
    const parentDashboardRes = await fetch(`${baseUrl}/dashboard/overview`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    assert(parentDashboardRes.status === 403, `Parent GET /dashboard/overview returns 403 Forbidden (got ${parentDashboardRes.status})`);

    // f) GET /reports/revenue
    const parentReportsRes = await fetch(`${baseUrl}/reports/revenue`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    assert(parentReportsRes.status === 403, `Parent GET /reports/revenue returns 403 Forbidden (got ${parentReportsRes.status})`);

    // g) GET /settings
    const parentSettingsRes = await fetch(`${baseUrl}/settings`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    assert(parentSettingsRes.status === 403, `Parent GET /settings returns 403 Forbidden (got ${parentSettingsRes.status})`);

    // -------------------------------------------------------------
    // Test 8: Privacy & Data Isolation on Results
    // -------------------------------------------------------------
    console.log("\n[8] Testing Results Privacy (No classmates names or sensitive internal data leaked)...");
    const resultsRes = await fetch(`${baseUrl}/parent/children/1/results`, {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    const resultsPayload = await resultsRes.json();
    assert(resultsRes.status === 200, "Fetched results for student 1");
    const examsList = resultsPayload.data?.results || [];
    
    // Verify results structure contains only published exams and child's own data
    for (const ex of examsList) {
      assert(ex.examName !== undefined, `Exam ${ex.examName} present`);
      assert(ex.percentage !== undefined, `Percentage ${ex.percentage}% calculated`);
      // Check subjects
      assert(Array.isArray(ex.subjects), `Subjects breakdown provided for exam`);
      // Ensure no raw classmate records leaked
      assert(!ex.classmates, "No classmates list leaked in results");
    }

    // -------------------------------------------------------------
    // Test 9: Deduplication of Parent Users when Adding Students
    // If two students share the same parent phone, they MUST map to the SAME parent user
    // -------------------------------------------------------------
    console.log("\n[9] Testing Parent User Deduplication on Same Phone Number...");
    const testSharedPhone = "0300-9991122";

    // Create First Student with shared phone
    const studentA = await createStudent(1, {
      name: "Sibling One",
      fatherName: "Kashif Ali",
      classId: 1,
      rollNo: "TEST-SIB-1",
      parentPhone: testSharedPhone,
      monthlyFee: 2500,
    });
    assert(!!studentA.parentUserId, `First sibling created and linked to parent user ID ${studentA.parentUserId}`);

    // Create Second Student with same parent phone (different formatting: 03009991122)
    const studentB = await createStudent(1, {
      name: "Sibling Two",
      fatherName: "Kashif Ali",
      classId: 2,
      rollNo: "TEST-SIB-2",
      parentPhone: "03009991122",
      monthlyFee: 2800,
    });
    assert(!!studentB.parentUserId, `Second sibling created with unhyphenated phone`);
    assert(
      studentA.parentUserId === studentB.parentUserId,
      `Both siblings with same phone linked to the EXACT SAME parent user ID (${studentA.parentUserId} === ${studentB.parentUserId})`
    );

    // Verify parent has both children in /parent/children
    const sharedParentToken = await loginParent(testSharedPhone);
    const sharedKidsRes = await fetch(`${baseUrl}/parent/children`, {
      headers: { Authorization: `Bearer ${sharedParentToken}` },
    });
    const sharedKidsData = await sharedKidsRes.json();
    const sharedKids = sharedKidsData.data || [];
    assert(
      sharedKids.length === 2,
      `Shared parent login sees both children (1 login, 2 children). Found: ${sharedKids.length}`
    );

    // Clean up test students & parent
    await query("DELETE FROM parent_students WHERE parent_user_id = :pId", { pId: studentA.parentUserId });
    await query("DELETE FROM students WHERE id IN (:sA, :sB)", { sA: studentA.id, sB: studentB.id });
    await query("DELETE FROM users WHERE id = :pId", { pId: studentA.parentUserId });
    console.log("  ✓ Test siblings and temporary parent user cleaned up.");

    console.log("\n============================================================");
    console.log(`🎉 ALL PARENT ACCESS TESTS PASSED! (${passed}/${passed + failed})`);
    console.log("============================================================\n");
  } finally {
    server.close();
    await pool.end();
  }
}

runTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});

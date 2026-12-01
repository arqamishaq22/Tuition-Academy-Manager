import "./test-env.js";
import app from "../src/app.js";
import { pool, testConnection, query } from "../src/config/db.js";

async function runTests() {
  console.log("------------------------------------------------------------");
  console.log("🧪 STARTING LOGIN ACTIVITY & RBAC BACKEND TESTS");
  console.log("------------------------------------------------------------");

  await testConnection();
  console.log("✓ Connected to MySQL database.");

  const server = app.listen(0);
  const port = server.address().port;
  const authUrl = `http://localhost:${port}/api/v1/auth`;
  const dashboardUrl = `http://localhost:${port}/api/v1/dashboard`;
  console.log(`✓ Test server running on port ${port}`);

  try {
    // -------------------------------------------------------------
    // Test 1: Owner login & Access GET /dashboard/login-activity (200 OK)
    // -------------------------------------------------------------
    console.log("\n[1] Testing Owner login and GET /dashboard/login-activity...");
    const ownerLoginRes = await fetch(`${authUrl}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0" },
      body: JSON.stringify({
        email: "owner@demo.com",
        password: "Demo@1234",
      }),
    });
    const ownerData = await ownerLoginRes.json();
    if (!ownerData.data?.accessToken) {
      throw new Error(`Owner login failed: ${JSON.stringify(ownerData)}`);
    }
    const ownerToken = ownerData.data.accessToken;
    console.log("    ✓ Owner logged in successfully.");

    const activityRes = await fetch(`${dashboardUrl}/login-activity?limit=20&page=1`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const activityData = await activityRes.json();
    console.log(`    Status: ${activityRes.status} (Expected: 200)`);
    if (activityRes.status !== 200) {
      throw new Error(`Failed to fetch login activity: ${JSON.stringify(activityData)}`);
    }

    const { items, pagination, currentlySignedIn } = activityData.data;
    console.log(`    Items returned: ${items.length}`);
    console.log(`    Pagination: page=${pagination.page}, limit=${pagination.limit}, total=${pagination.total}`);
    console.log(`    Currently signed in tokens count: ${currentlySignedIn}`);

    if (!Array.isArray(items) || typeof currentlySignedIn !== "number") {
      throw new Error("Invalid structure returned by login-activity endpoint.");
    }
    if (items.length > 0) {
      const first = items[0];
      console.log(`    Sample activity: user=${first.userName}, role=${first.role}, event=${first.event}, device=${first.device}, time=${first.time}`);
      if (!first.userName || !first.role || !first.event || !first.time) {
        throw new Error("Item missing required fields (userName, role, event, time).");
      }
    }
    console.log("    ✓ Test 1 Passed: Owner can access login activity endpoint.");

    // -------------------------------------------------------------
    // Test 2: Teacher login & GET /dashboard/login-activity (403 Forbidden)
    // -------------------------------------------------------------
    console.log("\n[2] Testing Teacher GET /dashboard/login-activity (403 Forbidden)...");
    const teacherLoginRes = await fetch(`${authUrl}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "hamza@brightfuture.edu.pk",
        password: "Demo@1234",
      }),
    });
    const teacherData = await teacherLoginRes.json();
    const teacherToken = teacherData.data?.accessToken;
    if (!teacherToken) {
      throw new Error(`Teacher login failed: ${JSON.stringify(teacherData)}`);
    }

    const teacherActRes = await fetch(`${dashboardUrl}/login-activity`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    console.log(`    Status: ${teacherActRes.status} (Expected: 403)`);
    if (teacherActRes.status !== 403) {
      throw new Error(`Expected 403 Forbidden for teacher, received ${teacherActRes.status}`);
    }
    console.log("    ✓ Test 2 Passed: Teacher correctly blocked with 403 Forbidden.");

    // -------------------------------------------------------------
    // Test 3: Parent login & GET /dashboard/login-activity (403 Forbidden)
    // -------------------------------------------------------------
    console.log("\n[3] Testing Parent GET /dashboard/login-activity (403 Forbidden)...");
    const parentLoginRes = await fetch(`${authUrl}/parent-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone: "0300-1110001",
      }),
    });
    const parentData = await parentLoginRes.json();
    const parentToken = parentData.data?.accessToken;
    if (!parentToken) {
      throw new Error(`Parent login failed: ${JSON.stringify(parentData)}`);
    }

    const parentActRes = await fetch(`${dashboardUrl}/login-activity`, {
      headers: { Authorization: `Bearer ${parentToken}` },
    });
    console.log(`    Status: ${parentActRes.status} (Expected: 403)`);
    if (parentActRes.status !== 403) {
      throw new Error(`Expected 403 Forbidden for parent, received ${parentActRes.status}`);
    }
    console.log("    ✓ Test 3 Passed: Parent correctly blocked with 403 Forbidden.");

    // -------------------------------------------------------------
    // Test 4: Failed Login Audit & Password Safety Check
    // -------------------------------------------------------------
    console.log("\n[4] Testing Failed Login Audit & Password Safety...");
    const secretWrongPassword = `SuperSecretBadPassword_${Date.now()}`;
    const failedLoginRes = await fetch(`${authUrl}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "TestBrowser/1.0" },
      body: JSON.stringify({
        email: "owner@demo.com",
        password: secretWrongPassword,
      }),
    });
    console.log(`    Status: ${failedLoginRes.status} (Expected: 401)`);
    if (failedLoginRes.status !== 401) {
      throw new Error(`Expected 401 for bad password, received ${failedLoginRes.status}`);
    }

    // Verify database activity_logs
    const recentLogs = await query(
      `SELECT * FROM activity_logs 
       WHERE action = 'USER_LOGIN_FAILED' 
       ORDER BY id DESC LIMIT 5`
    );
    console.log(`    Found ${recentLogs.length} failed login logs.`);
    if (recentLogs.length === 0) {
      throw new Error("No USER_LOGIN_FAILED activity log found in database!");
    }

    const lastFailed = recentLogs[0];
    const metaStr = typeof lastFailed.meta === "string" ? lastFailed.meta : JSON.stringify(lastFailed.meta);
    console.log(`    Latest failed login meta: ${metaStr}`);

    if (metaStr.includes(secretWrongPassword)) {
      throw new Error("CRITICAL SECURITY FLAW: Password found in activity_logs meta!");
    }
    console.log("    ✓ Test 4 Passed: Failed login logged and password safely excluded.");

    // -------------------------------------------------------------
    // Test 5: Role Filtering on Login Activity
    // -------------------------------------------------------------
    console.log("\n[5] Testing Role Filtering on GET /dashboard/login-activity?role=owner...");
    const filterRes = await fetch(`${dashboardUrl}/login-activity?role=owner&limit=10`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const filterData = await filterRes.json();
    console.log(`    Status: ${filterRes.status} (Expected: 200)`);
    if (filterRes.status !== 200) {
      throw new Error(`Filter request failed: ${JSON.stringify(filterData)}`);
    }
    const nonOwnerItems = filterData.data.items.filter((i) => i.role.toLowerCase() !== "owner");
    if (nonOwnerItems.length > 0) {
      throw new Error(`Role filter returned non-owner items: ${JSON.stringify(nonOwnerItems)}`);
    }
    console.log(`    Filtered items count: ${filterData.data.items.length} (all owner)`);
    console.log("    ✓ Test 5 Passed: Role filtering works properly.");

    console.log("\n============================================================");
    console.log("🎉 ALL LOGIN ACTIVITY & RBAC TESTS PASSED SUCCESSFULLY!");
    console.log("============================================================\n");
  } finally {
    server.close();
    await pool.end();
  }
}

runTests().catch((err) => {
  console.error("❌ Test failed:", err);
  process.exit(1);
});

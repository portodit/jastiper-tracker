import pg from "pg";
import bcrypt from "bcryptjs";

const pool = new pg.Pool({ connectionString: "postgresql://jastiper:jastiper123@localhost:5432/jastiper_db" });

async function resetPassword() {
  const password = process.env.RESET_PASSWORD ?? '';
  if (!password) {
    console.error("RESET_PASSWORD belum diset. Contoh: RESET_PASSWORD=... node reset_password.mjs");
    return;
  }
  const salt = await bcrypt.genSalt(10);
  const hash = await bcrypt.hash(password, salt);
  
  try {
    const res = await pool.query(
      "UPDATE users SET password_hash = $1 WHERE email = 'bliaditdev@gmail.com' RETURNING *",
      [hash]
    );
    if (res.rowCount > 0) {
      console.log("Password reset successfully for bliaditdev@gmail.com");
      console.log("New hash:", hash);
    } else {
      console.log("User not found");
    }
  } catch (err) {
    console.error("Error resetting password:", err.message);
  } finally {
    pool.end();
  }
}

resetPassword();
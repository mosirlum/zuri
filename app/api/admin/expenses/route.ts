import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { toAmount, toText, toDate } from "@/lib/validate";
import { neon } from "@neondatabase/serverless";
import { logActivity } from "@/lib/activity";
import { requireBoss, isGuardFailure } from "@/lib/guards";

const sql = neon(process.env.DATABASE_URL!);

export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const role = (session.user as any)?.role;
  if (role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const expenses = await sql`
      SELECT e.*, b.booking_ref
      FROM expenses e
      LEFT JOIN bookings b ON e.booking_id = b.id
      ORDER BY e.expense_date DESC
    `;
    return NextResponse.json(expenses);
  } catch (err) {
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const role = (session.user as any)?.role;
  if (role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const {
      category, description, amount, currency,
      expense_date, expense_type, period_months, next_due_date
    } = body;

    const amt = toAmount(amount);
    if (amt <= 0 || !toText(category, 60)) {
      return NextResponse.json({ error: "Category and an amount above 0 are required" }, { status: 400 });
    }

    if (/^other_/.test(String(category)) && !toText(description, 300)) {
      return NextResponse.json({ error: "Write what this expense is" }, { status: 400 });
    }

    const result = await sql`
      INSERT INTO expenses (
        category, description, amount, currency,
        expense_date, expense_type, period_months, next_due_date
      ) VALUES (
        ${toText(category, 60)},
        ${toText(description, 300)},
        ${amt},
        ${currency || 'TZS'},
        ${toDate(expense_date) || new Date().toISOString().split("T")[0]},
        ${expense_type || 'monthly'},
        ${parseInt(period_months) || 1},
        ${next_due_date || null}
      ) RETURNING *
    `;
    await logActivity(session, "Expense added", `${toText(category, 60)} · ${amt.toLocaleString("en-US")} TZS`);
    return NextResponse.json(result[0]);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
}

// Fixed and periodic costs can be corrected or removed in place. Trip costs are written by the
// booking's invoice, so they are changed there, otherwise the booking and the books would disagree.
export async function PUT(req: NextRequest) {
  const g = await requireBoss();
  if (isGuardFailure(g)) return g.response;
  try {
    const body = await req.json();
    const id = Number(body.id);
    const amt = toAmount(body.amount);
    const category = toText(body.category, 60);
    if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "Missing expense" }, { status: 400 });
    if (amt <= 0 || !category) return NextResponse.json({ error: "Category and an amount above 0 are required" }, { status: 400 });
    if (/^other_/.test(category) && !toText(body.description, 300)) return NextResponse.json({ error: "Write what this expense is" }, { status: 400 });
    const periodic = body.expense_type === "periodic";
    const result = await sql`
      UPDATE expenses SET
        category = ${category},
        description = ${toText(body.description, 300)},
        amount = ${amt},
        expense_date = ${toDate(body.expense_date) || new Date().toISOString().split("T")[0]},
        expense_type = ${periodic ? "periodic" : "monthly"},
        period_months = ${periodic ? (parseInt(body.period_months) || 1) : 1},
        next_due_date = ${periodic ? (toDate(body.next_due_date) || null) : null},
        updated_at = NOW()
      WHERE id = ${id} AND booking_id IS NULL
      RETURNING *`;
    if (!result.length) return NextResponse.json({ error: "This cost belongs to a booking. Change it on the booking's invoice." }, { status: 409 });
    await logActivity(g.session, "Expense edited", `${category} · ${amt.toLocaleString("en-US")} TZS`);
    return NextResponse.json(result[0]);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const g = await requireBoss();
  if (isGuardFailure(g)) return g.response;
  try {
    const id = Number(new URL(req.url).searchParams.get("id"));
    if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "Missing expense" }, { status: 400 });
    const result = await sql`DELETE FROM expenses WHERE id = ${id} AND booking_id IS NULL RETURNING category, amount`;
    if (!result.length) return NextResponse.json({ error: "This cost belongs to a booking. Change it on the booking's invoice." }, { status: 409 });
    await logActivity(g.session, "Expense deleted", `${(result[0] as any).category} · ${Math.round(Number((result[0] as any).amount)).toLocaleString("en-US")} TZS`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
}

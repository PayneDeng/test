import {
  createPersonnel,
  listPersonnel,
  PersonnelConflictError,
  PersonnelInputError,
} from "@/db/personnel";

function positiveInteger(value: string | null): number | undefined {
  if (!value) return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function errorResponse(error: unknown) {
  if (error instanceof PersonnelInputError) {
    return Response.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof PersonnelConflictError) {
    return Response.json({ error: error.message }, { status: 409 });
  }

  console.error("Personnel API error", error);
  return Response.json({ error: "服务暂时不可用，请稍后再试" }, { status: 500 });
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const result = await listPersonnel({
      search: params.get("search") ?? "",
      status: params.get("status") ?? "",
      page: positiveInteger(params.get("page")),
      pageSize: positiveInteger(params.get("pageSize")),
    });
    return Response.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const record = await createPersonnel(await request.json());
    return Response.json({ record }, { status: 201 });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return Response.json({ error: "请求内容不是有效的 JSON" }, { status: 400 });
    }
    return errorResponse(error);
  }
}

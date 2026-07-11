import {
  deletePersonnel,
  getPersonnel,
  PersonnelConflictError,
  PersonnelInputError,
  PersonnelNotFoundError,
  updatePersonnel,
} from "@/db/personnel";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function errorResponse(error: unknown) {
  if (error instanceof PersonnelInputError) {
    return Response.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof PersonnelNotFoundError) {
    return Response.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof PersonnelConflictError) {
    return Response.json({ error: error.message }, { status: 409 });
  }

  console.error("Personnel API error", error);
  return Response.json({ error: "服务暂时不可用，请稍后再试" }, { status: 500 });
}

async function routeId(context: RouteContext): Promise<string> {
  const { id } = await context.params;
  return decodeURIComponent(id);
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    return Response.json({ record: await getPersonnel(await routeId(context)) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const record = await updatePersonnel(
      await routeId(context),
      await request.json()
    );
    return Response.json({ record });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return Response.json({ error: "请求内容不是有效的 JSON" }, { status: 400 });
    }
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await deletePersonnel(await routeId(context));
    return Response.json({ success: true });
  } catch (error) {
    return errorResponse(error);
  }
}

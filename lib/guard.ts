/** 網站沒有登入，所以擋掉別的網頁叫瀏覽器代送的寫入請求，免得被偷偷生圖花錢。 */
export const guarded = <A extends unknown[]>(handler: (request: Request, ...args: A) => Promise<Response>) =>
  async (request: Request, ...args: A): Promise<Response> => {
    const site = request.headers.get("sec-fetch-site");
    if (site !== null && site !== "same-origin" && site !== "none") return Response.json({ error: "只接受從這個網站送出的請求" }, { status: 403 });
    return handler(request, ...args);
  };

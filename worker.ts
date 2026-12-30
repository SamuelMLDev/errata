export default { async fetch(req: Request, env: { ASSETS: { fetch(r: Request): Promise<Response> } }) { return env.ASSETS.fetch(req) } }

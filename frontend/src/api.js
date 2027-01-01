async function call(path, method = 'GET', body) {
  let res
  try {
    res = await fetch(`/api/scrolls${path}`, {
      method,
      headers: body && { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    })
  } catch {
    throw new Error('The server is not answering. Check that run.py is still running.')
  }
  if (res.status === 204) return null
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const detail = typeof data?.detail === 'string' ? data.detail : `The server refused the request (${res.status}).`
    throw Object.assign(new Error(detail), { status: res.status })
  }
  return data
}

export const api = {
  list: () => call(''),
  get: (id) => call(`/${id}`),
  save: (id, scroll) => (id ? call(`/${id}`, 'PUT', scroll) : call('', 'POST', scroll)),
  remove: (id) => call(`/${id}`, 'DELETE'),
}

-- Neovim plugin adapter for Duo Pulse using duopulse-cli (v1 activity-first sync)
local M = {}

M.config = {
  cli_bin = "duopulse-cli",
  api_url = vim.env.DUOPULSE_API_URL or "http://localhost:8080",
  token = vim.env.DUOPULSE_API_TOKEN or "",
  enabled = true,
}

local function spawn_cli(args)
  if not M.config.enabled then
    return
  end
  if vim.system then
    vim.system(vim.list_extend({ M.config.cli_bin }, args), { detach = true })
  end
end

function M.record_event(activity_type, edits, saves)
  local ft = vim.bo.filetype
  if ft == "" then
    ft = "plaintext"
  end
  local cwd = vim.fn.fnamemodify(vim.fn.getcwd(), ":t")
  local buf_name = vim.api.nvim_buf_get_name(0)
  local rel = buf_name ~= "" and vim.fn.fnamemodify(buf_name, ":.") or ""

  spawn_cli({
    "record",
    "--editor", "neovim",
    "--language", ft,
    "--workspace", cwd,
    "--file", rel,
    "--type", activity_type,
    "--edits", tostring(edits or 0),
    "--saves", tostring(saves or 0),
  })
end

function M.flush()
  if M.config.token == "" then
    return
  end
  spawn_cli({
    "flush",
    "--api-url", M.config.api_url,
    "--token", M.config.token,
  })
end

function M.setup(opts)
  M.config = vim.tbl_deep_extend("force", M.config, opts or {})
  local group = vim.api.nvim_create_augroup("DuoPulseActivity", { clear = true })

  vim.api.nvim_create_autocmd({ "TextChanged", "TextChangedI" }, {
    group = group,
    callback = function()
      M.record_event("editing", 1, 0)
    end,
  })

  vim.api.nvim_create_autocmd("BufWritePost", {
    group = group,
    callback = function()
      M.record_event("saving", 0, 1)
      M.flush()
    end,
  })
end

return M

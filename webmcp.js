/* webmcp.js — tools an AI agent can call instead of reading the page (WebMCP, a
   draft standard). theme.js fetches this file only where the browser has the API,
   so nobody else pays for it. Every page has the same two: get_current_page and
   go_to_page. Strata's own tools are on Strata's own pages, in its own repo.

   A tool never throws: agents would see only "UnknownError". It answers with a line
   that begins "Error:" and says what to do. Described in llms.txt and llms-full.txt. */
(function () {
  var context = document.modelContext;
  var root = new URL('.', document.currentScript.src);

  var PAGES = [
    { name: 'home', file: '', purpose: 'Russell Dillin’s name, the joys of the craft in Frederick P. Brooks Jr.’s words, and a Christmas Eve card.' },
    { name: 'writings', file: 'writing.html', purpose: 'Occasional posts.' },
    { name: 'links', file: 'links.html', purpose: 'Russell Dillin’s profiles and projects.' },
    { name: 'strata', file: 'strata/', purpose: 'Play Strata in the browser. It has its own pages and its own tools.' },
    { name: 'about', file: 'about.html', purpose: 'Who Russell Dillin is, and what he works with.' }
  ];

  // GitHub Pages serves a page with or without its .html, and home as index.html.
  function place(path) {
    return path.replace(/\.html$/, '').replace(/\/index$/, '/');
  }

  function currentPage() {
    return PAGES.find(function (p) {
      return place(new URL(p.file, root).pathname) === place(location.pathname);
    });
  }

  function names(list, key) {
    return list.map(function (item) { return item[key]; }).join(', ');
  }

  function fail(message) {
    return 'Error: ' + message;
  }

  var NOTHING = { type: 'object', properties: {} };

  var tools = [
    {
      name: 'get_current_page',
      description: 'Says which page of rastreus.com is open and what it is for, and lists the pages go_to_page can open.',
      inputSchema: NOTHING,
      annotations: { readOnlyHint: true },
      run: function () {
        var page = currentPage();
        return {
          page: page ? page.name : 'not found',
          title: document.title,
          url: location.href,
          purpose: page ? page.purpose : 'There is no page at this address.',
          pages: PAGES.map(function (p) { return { name: p.name, purpose: p.purpose }; })
        };
      }
    },
    {
      name: 'go_to_page',
      description: 'Opens a page of rastreus.com in this tab. Strata has tools of its own, there once it is open.',
      inputSchema: {
        type: 'object',
        properties: {
          page: { type: 'string', enum: PAGES.map(function (p) { return p.name; }), description: 'The page to open.' }
        },
        required: ['page']
      },
      run: function (input) {
        var page = PAGES.find(function (p) { return p.name === input.page; });
        if (!page) return fail('there is no page by that name. Pages: ' + names(PAGES, 'name') + '.');
        if (page === currentPage()) return 'The ' + page.name + ' page is already open.';
        // Answer first: leaving the page ends the call.
        setTimeout(function () { location.assign(new URL(page.file, root).href); }, 0);
        return 'Opening the ' + page.name + ' page.';
      }
    }
  ];

  function forAgent(tool) {
    var run = tool.run;
    return {
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations: tool.annotations || {},
      execute: async function (input) {
        try {
          return await run(input || {});
        } catch (e) {
          return fail('this tool failed (' + e.message + '). The page still works by hand.');
        }
      }
    };
  }

  // Both tools or none: half a set would mislead an agent.
  async function register() {
    var batch = new AbortController();
    try {
      await Promise.all(tools.map(function (tool) {
        return context.registerTool(forAgent(tool), { signal: batch.signal });
      }));
    } catch (e) {
      batch.abort();
    }
  }

  try {
    var registered = register();
    if (typeof context.waitForToolsUntil === 'function') context.waitForToolsUntil(registered);
  } catch (e) {}
})();

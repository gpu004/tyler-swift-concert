import { defineRule, eslintCompatPlugin } from "@oxlint/plugins";

const noCommentsRule = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Disallow code comments." },
    messages: {
      comment: "Delete this comment. Say it with a clearer name, a type, or a test instead.",
    },
  },
  createOnce(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          context.report({ loc: comment.loc, messageId: "comment" });
        }
      },
    };
  },
});

export default eslintCompatPlugin({
  meta: { name: "project" },
  rules: { "no-comments": noCommentsRule },
});

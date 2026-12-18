import { count } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { codingProblems, notifications, questionPapers, vtuResources } from '../db/schema.ts';

let seeded = false;

const STARTER_PROBLEMS = [
  {
    slug: 'two-sum-indices',
    title: 'Two Sum Indices',
    difficulty: 'Easy',
    topic: 'Arrays & Hashing',
    supportedLanguagesJson: JSON.stringify(['C', 'C++', 'Python', 'Java']),
    description:
      'Given an array of integers nums and an integer target, return the zero-based indices of the two numbers such that they add up to target. Assume exactly one valid solution exists and you cannot use the same element twice.',
    sampleInput: 'nums = [2, 7, 11, 15], target = 9',
    sampleOutput: '[0, 1]',
    starterCodeJson: JSON.stringify({
      Python: 'def two_sum(nums, target):\n    # Write your O(n) solution using a hash map\n    pass\n',
      'C++': '#include <vector>\n#include <unordered_map>\nusing namespace std;\n\nvector<int> twoSum(vector<int>& nums, int target) {\n    // Write your solution here\n    return {};\n}\n',
      Java: 'import java.util.*;\nclass Solution {\n    public int[] twoSum(int[] nums, int target) {\n        // Write your solution here\n        return new int[]{};\n    }\n}\n',
      C: '#include <stdio.h>\n// Return indices via out_i and out_j\nvoid twoSum(int nums[], int n, int target, int* out_i, int* out_j) {\n    // Write your solution here\n}\n',
    }),
    testCasesJson: JSON.stringify([
      { name: 'Basic pair', input: 'nums = [2, 7, 11, 15], target = 9', expected: '[0, 1]' },
      { name: 'Duplicate values', input: 'nums = [3, 3], target = 6', expected: '[0, 1]' },
      { name: 'Negative integers', input: 'nums = [-3, 4, 3, 90], target = 0', expected: '[0, 2]' },
    ]),
  },
  {
    slug: 'valid-parentheses',
    title: 'Balanced Parentheses Check',
    difficulty: 'Easy',
    topic: 'Stacks',
    supportedLanguagesJson: JSON.stringify(['C', 'C++', 'Python', 'Java']),
    description:
      'Given a string s containing only the characters (, ), {, }, [ and ], determine if the input string has properly nested and closed brackets.',
    sampleInput: 's = "{[()]}"',
    sampleOutput: 'true',
    starterCodeJson: JSON.stringify({
      Python: 'def is_valid(s: str) -> bool:\n    # Use a stack to validate matching pairs\n    pass\n',
      'C++': '#include <string>\n#include <stack>\nusing namespace std;\n\nbool isValid(string s) {\n    // Write your solution here\n    return false;\n}\n',
      Java: 'import java.util.*;\nclass Solution {\n    public boolean isValid(String s) {\n        // Write your solution here\n        return false;\n    }\n}\n',
      C: '#include <stdbool.h>\n#include <string.h>\nbool isValid(const char* s) {\n    // Write your solution here\n    return false;\n}\n',
    }),
    testCasesJson: JSON.stringify([
      { name: 'Nested valid', input: '"{[()]}"', expected: 'true' },
      { name: 'Mismatched order', input: '"([)]"', expected: 'false' },
      { name: 'Unclosed bracket', input: '"((("', expected: 'false' },
    ]),
  },
  {
    slug: 'reverse-linked-list',
    title: 'Reverse Singly Linked List',
    difficulty: 'Easy',
    topic: 'Linked Lists',
    supportedLanguagesJson: JSON.stringify(['C', 'C++', 'Python', 'Java']),
    description:
      'Given the head of a singly linked list, reverse the list iteratively or recursively and return the new head.',
    sampleInput: '1 -> 2 -> 3 -> 4 -> NULL',
    sampleOutput: '4 -> 3 -> 2 -> 1 -> NULL',
    starterCodeJson: JSON.stringify({
      Python: 'def reverse_list(head):\n    prev, curr = None, head\n    # Complete the pointer reversal\n    return prev\n',
      'C++': 'struct ListNode { int val; ListNode* next; };\nListNode* reverseList(ListNode* head) {\n    // Write your solution here\n    return nullptr;\n}\n',
      Java: 'class Solution {\n    public ListNode reverseList(ListNode head) {\n        // Write your solution here\n        return null;\n    }\n}\n',
      C: 'struct Node { int data; struct Node* next; };\nstruct Node* reverseList(struct Node* head) {\n    // Write your solution here\n    return NULL;\n}\n',
    }),
    testCasesJson: JSON.stringify([
      { name: 'Four nodes', input: '[1, 2, 3, 4]', expected: '[4, 3, 2, 1]' },
      { name: 'Single node', input: '[9]', expected: '[9]' },
      { name: 'Empty list', input: '[]', expected: '[]' },
    ]),
  },
  {
    slug: 'longest-substring-unique',
    title: 'Longest Substring Without Repeating Characters',
    difficulty: 'Medium',
    topic: 'Sliding Window',
    supportedLanguagesJson: JSON.stringify(['C', 'C++', 'Python', 'Java']),
    description:
      'Given a string s, find the length of the longest contiguous substring that contains no duplicate characters.',
    sampleInput: 's = "abcabcbb"',
    sampleOutput: '3',
    starterCodeJson: JSON.stringify({
      Python: 'def length_of_longest_substring(s: str) -> int:\n    # Apply sliding window with last-seen index map\n    pass\n',
      'C++': '#include <string>\n#include <unordered_map>\nusing namespace std;\n\nint lengthOfLongestSubstring(string s) {\n    // Write your solution here\n    return 0;\n}\n',
      Java: 'import java.util.*;\nclass Solution {\n    public int lengthOfLongestSubstring(String s) {\n        // Write your solution here\n        return 0;\n    }\n}\n',
      C: '#include <string.h>\nint lengthOfLongestSubstring(const char* s) {\n    // Write your solution here\n    return 0;\n}\n',
    }),
    testCasesJson: JSON.stringify([
      { name: 'Repeating pattern', input: '"abcabcbb"', expected: '3' },
      { name: 'All identical', input: '"bbbbb"', expected: '1' },
      { name: 'Window jump', input: '"pwwkew"', expected: '3' },
    ]),
  },
  {
    slug: 'binary-tree-level-order',
    title: 'Binary Tree Level Order Traversal',
    difficulty: 'Medium',
    topic: 'Trees & BFS',
    supportedLanguagesJson: JSON.stringify(['C', 'C++', 'Python', 'Java']),
    description:
      'Given the root of a binary tree, return its node values level by level from left to right as a list of lists.',
    sampleInput: 'root = [3, 9, 20, null, null, 15, 7]',
    sampleOutput: '[[3], [9, 20], [15, 7]]',
    starterCodeJson: JSON.stringify({
      Python: 'from collections import deque\n\ndef level_order(root):\n    # Perform BFS level-by-level\n    pass\n',
      'C++': '#include <vector>\n#include <queue>\nusing namespace std;\n\nvector<vector<int>> levelOrder(TreeNode* root) {\n    // Write your solution here\n    return {};\n}\n',
      Java: 'import java.util.*;\nclass Solution {\n    public List<List<Integer>> levelOrder(TreeNode root) {\n        // Write your solution here\n        return new ArrayList<>();\n    }\n}\n',
      C: '// Implement queue-based BFS traversal printing each level on a new line\nvoid levelOrder(struct TreeNode* root) {\n    // Write your solution here\n}\n',
    }),
    testCasesJson: JSON.stringify([
      { name: 'Balanced 3 levels', input: '[3, 9, 20, null, null, 15, 7]', expected: '[[3], [9, 20], [15, 7]]' },
      { name: 'Single root', input: '[1]', expected: '[[1]]' },
      { name: 'Empty tree', input: '[]', expected: '[]' },
    ]),
  },
  {
    slug: 'coin-change-min',
    title: 'Minimum Coins to Make Amount',
    difficulty: 'Medium',
    topic: 'Dynamic Programming',
    supportedLanguagesJson: JSON.stringify(['C', 'C++', 'Python', 'Java']),
    description:
      'You are given coin denominations and a target amount. Compute the fewest number of coins needed to make up that amount, or return -1 if impossible.',
    sampleInput: 'coins = [1, 2, 5], amount = 11',
    sampleOutput: '3',
    starterCodeJson: JSON.stringify({
      Python: 'def coin_change(coins, amount: int) -> int:\n    # Bottom-up 1D DP array\n    pass\n',
      'C++': '#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint coinChange(vector<int>& coins, int amount) {\n    // Write your solution here\n    return -1;\n}\n',
      Java: 'import java.util.*;\nclass Solution {\n    public int coinChange(int[] coins, int amount) {\n        // Write your solution here\n        return -1;\n    }\n}\n',
      C: 'int coinChange(int coins[], int n, int amount) {\n    // Write your solution here\n    return -1;\n}\n',
    }),
    testCasesJson: JSON.stringify([
      { name: 'Standard case', input: 'coins = [1, 2, 5], amount = 11', expected: '3' },
      { name: 'Impossible case', input: 'coins = [2], amount = 3', expected: '-1' },
      { name: 'Zero amount', input: 'coins = [1], amount = 0', expected: '0' },
    ]),
  },
  {
    slug: 'dijkstra-shortest-path',
    title: 'Shortest Path in Weighted Graph',
    difficulty: 'Hard',
    topic: 'Graphs',
    supportedLanguagesJson: JSON.stringify(['C', 'C++', 'Python', 'Java']),
    description:
      'Given n vertices, directed weighted edges with non-negative weights, and a source vertex src, return the shortest distance from src to every vertex using Dijkstra algorithm (use -1 for unreachable vertices).',
    sampleInput: 'n = 4, edges = [[0,1,4],[0,2,1],[2,1,2],[1,3,1]], src = 0',
    sampleOutput: '[0, 3, 1, 4]',
    starterCodeJson: JSON.stringify({
      Python: 'import heapq\n\ndef dijkstra(n, edges, src):\n    # Build adjacency list and run min-heap Dijkstra\n    pass\n',
      'C++': '#include <vector>\n#include <queue>\nusing namespace std;\n\nvector<int> dijkstra(int n, vector<vector<int>>& edges, int src) {\n    // Write your solution here\n    return {};\n}\n',
      Java: 'import java.util.*;\nclass Solution {\n    public int[] dijkstra(int n, int[][] edges, int src) {\n        // Write your solution here\n        return new int[]{};\n    }\n}\n',
      C: '// Implement Dijkstra shortest path for non-negative edge weights\nvoid dijkstra(int n, int adj[100][100], int src, int dist[]) {\n    // Write your solution here\n}\n',
    }),
    testCasesJson: JSON.stringify([
      { name: 'Relaxation via intermediate node', input: 'n=4, edges=[[0,1,4],[0,2,1],[2,1,2],[1,3,1]], src=0', expected: '[0, 3, 1, 4]' },
      { name: 'Unreachable node', input: 'n=3, edges=[[0,1,5]], src=0', expected: '[0, 5, -1]' },
    ]),
  },
  {
    slug: 'sql-second-highest-salary',
    title: 'Second Highest Distinct Salary',
    difficulty: 'Easy',
    topic: 'SQL Queries',
    supportedLanguagesJson: JSON.stringify(['SQL']),
    description:
      'Given table Employees(id INT, name VARCHAR, department VARCHAR, salary INT), write a SQL query to return the second highest distinct salary. Return NULL if there is no second highest salary.',
    sampleInput: 'Employees: (1, Asha, CS, 90000), (2, Ravi, CS, 75000), (3, Meera, IS, 90000)',
    sampleOutput: '75000',
    starterCodeJson: JSON.stringify({
      SQL: '-- Write a PostgreSQL-compatible query returning column second_highest_salary\nSELECT NULL AS second_highest_salary;\n',
    }),
    testCasesJson: JSON.stringify([
      { name: 'Duplicate top salary', input: '90000, 75000, 90000', expected: '75000' },
      { name: 'Single employee', input: '60000', expected: 'NULL' },
      { name: 'All identical salaries', input: '50000, 50000', expected: 'NULL' },
    ]),
  },
  {
    slug: 'sql-department-top-earners',
    title: 'Department Average Above Campus Mean',
    difficulty: 'Medium',
    topic: 'SQL Queries',
    supportedLanguagesJson: JSON.stringify(['SQL']),
    description:
      'Given Students(id INT, name VARCHAR, branch VARCHAR, cgpa NUMERIC), write a SQL query listing each branch whose average CGPA is strictly greater than the overall campus average CGPA, ordered by average CGPA descending.',
    sampleInput: 'Students across CSE, ECE, ME with varying CGPAs',
    sampleOutput: 'branch | avg_cgpa (only branches above overall mean)',
    starterCodeJson: JSON.stringify({
      SQL: '-- Return branch and rounded avg_cgpa\nSELECT branch, ROUND(AVG(cgpa), 2) AS avg_cgpa\nFROM Students\nGROUP BY branch;\n',
    }),
    testCasesJson: JSON.stringify([
      { name: 'Filter via HAVING subquery', input: 'Mixed branches', expected: 'Only branches > overall AVG(cgpa)' },
      { name: 'Sort order', input: 'Multiple qualifying branches', expected: 'Ordered DESC by avg_cgpa' },
    ]),
  },
  {
    slug: 'lru-cache-design',
    title: 'Design LRU Cache (O(1) Operations)',
    difficulty: 'Hard',
    topic: 'Design & Hashing',
    supportedLanguagesJson: JSON.stringify(['Python', 'C++', 'Java']),
    description:
      'Design a data structure for a Least Recently Used (LRU) cache supporting get(key) and put(key, value) in O(1) average time complexity. Evict the least recently used key when capacity is exceeded.',
    sampleInput: 'capacity=2; put(1,1), put(2,2), get(1), put(3,3), get(2)',
    sampleOutput: '1, -1',
    starterCodeJson: JSON.stringify({
      Python: 'from collections import OrderedDict\n\nclass LRUCache:\n    def __init__(self, capacity: int):\n        pass\n    def get(self, key: int) -> int:\n        pass\n    def put(self, key: int, value: int) -> None:\n        pass\n',
      'C++': 'class LRUCache {\npublic:\n    LRUCache(int capacity) {}\n    int get(int key) { return -1; }\n    void put(int key, int value) {}\n};\n',
      Java: 'class LRUCache {\n    public LRUCache(int capacity) {}\n    public int get(int key) { return -1; }\n    public void put(int key, int value) {}\n}\n',
    }),
    testCasesJson: JSON.stringify([
      { name: 'Evict LRU key', input: 'cap=2; put(1,1), put(2,2), get(1), put(3,3), get(2)', expected: 'get(1)=1, get(2)=-1' },
      { name: 'Update existing key', input: 'cap=2; put(1,1), put(1,10), get(1)', expected: '10' },
    ]),
  },
];

export async function ensureEcosystemSeedData(): Promise<void> {
  if (seeded) return;

  const [probCount] = await db.select({ value: count() }).from(codingProblems);
  if (probCount.value === 0) {
    for (const p of STARTER_PROBLEMS) {
      await db.insert(codingProblems).values(p).onConflictDoNothing();
    }
  }

  const [notifCount] = await db.select({ value: count() }).from(notifications);
  if (notifCount.value === 0) {
    const [[resCount], [paperCount]] = await Promise.all([
      db.select({ value: count() }).from(vtuResources),
      db.select({ value: count() }).from(questionPapers),
    ]);

    await db.insert(notifications).values([
      {
        userId: null,
        category: 'notes',
        title: 'VTU Notes Library Updated',
        message: `${resCount.value} cataloged VTU resources (including module-wise Google Drive notes, syllabi, and lab PDFs) are ready to browse in the Digital Library.`,
        linkRoute: 'library',
        isRead: false,
      },
      {
        userId: null,
        category: 'papers',
        title: 'Previous Year & Model Question Papers Live',
        message: `${paperCount.value} official VTU model papers and previous year question papers (2023-2026) are available with inline PDF preview.`,
        linkRoute: 'vtu-papers',
        isRead: false,
      },
      {
        userId: null,
        category: 'exam',
        title: 'Try Smart Exam Prep & AI Revision',
        message: 'Generate timed CIE, SEE, and module-wise quizzes or convert uploaded PDF notes into flashcards in English or Hindi.',
        linkRoute: 'exams',
        isRead: false,
      },
    ]);
  }

  seeded = true;
}

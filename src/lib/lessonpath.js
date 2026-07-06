// Learning Path: a curated concept-ordered walk through the problem set.
// Every step reuses a concept the learner has already met and introduces at
// least one brand-new concept. A few steps open a "new module" (a fresh
// pattern with no overlap) — these are the natural chapter breaks.

export const CONCEPT_LABEL = {
  loop:"Loops & iteration", cond:"Conditional branching", modulo:"Modulo / divisibility",
  buildArr:"Building a result array", xor:"XOR bit trick", mathSum:"Sum-formula math",
  arr:"Array indexing", hashSet:"Hash set (membership)", hashMap:"Hash map (key→value)",
  freq:"Frequency counting", twoPtr:"Two pointers", inPlace:"In-place mutation",
  sortedArr:"Sorted-array property", sorting:"Sorting", complement:"Complement lookup",
  greedy:"Greedy running value", kadane:"Kadane running-sum", runMin:"Track a running min",
  prefix:"Prefix products/sums", prefixHash:"Prefix-sum + hashmap", str:"String manipulation",
  carry:"Digit carry", readWrite:"Read/write pointer", partition:"Stable partition",
  grouping:"Group by key", bucket:"Bucket sort", seq:"Sequence extension",
  boyer:"Boyer–Moore vote", win:"Sliding window", winFixed:"Fixed-size window", winVar:"Variable-size window",
  stack:"Stack (LIFO)", monoStack:"Monotonic stack", matrix:"2-D matrix",
  transpose:"Matrix transpose", sim:"Grid simulation", backtrack:"Backtracking",
  dfs:"Depth-first search", recursion:"Recursion", grid:"Grid traversal",
  bfs:"Breadth-first search", queue:"Queue (FIFO)", multiBfs:"Multi-source BFS",
  intervals:"Interval merging", tree:"Binary tree", treeDfs:"Tree DFS", treeBfs:"Level-order (tree BFS)",
  pathNode:"Path-through-node combine", mutate:"Structural mutation",
  dp1:"1-D dynamic programming", dp2:"2-D dynamic programming", nonAdj:"Non-adjacent choice",
  unbounded:"Unbounded choices", lisPatch:"Patience/LIS", binSearch:"Binary search",
  insertPt:"Insertion point", topo:"Topological sort", graph:"Graph modeling", indeg:"In-degree tracking",
  mergeTwo:"Merge two sequences", vertScan:"Vertical scan", countCompare:"Compare two counts",
  twoPass:"Two-pass scan", filterNorm:"Filter + normalize", converge:"Converging pointers",
  dedupe:"Skip duplicates", areaWH:"Area = width × height", winCount:"Window count constraint",
  needMap:"Need/have counts", postfix:"Postfix evaluation", histSpan:"Histogram spans",
  markers:"Row/col markers", boxKey:"Row/col/box keys", connComp:"Connected components",
  fill:"Region fill", bfsDist:"BFS shortest distance", flatIdx:"Flattened 2-D index",
  pivotHalf:"Pick the sorted half",
};

// fn -> concept tags (curated). First tag(s) are the shared/structural ideas;
// later tags include the problem's signature (its brand-new concept).
export const PROBLEM_TAGS = {
  fizzBuzz:["loop","cond","modulo","buildArr"],
  containsDuplicate:["loop","arr","hashSet"],
  reverseString:["arr","twoPtr","inPlace"],
  singleNumber:["loop","arr","xor"],
  missingNumber:["loop","arr","mathSum"],
  majorityElement:["loop","arr","boyer"],
  mergeSorted:["arr","twoPtr","inPlace","sortedArr","mergeTwo"],
  removeDuplicates:["arr","twoPtr","inPlace","sortedArr","readWrite"],
  runningSum:["loop","arr","buildArr","prefix"],
  maxSubArray:["loop","arr","greedy","kadane"],
  maxProfit:["loop","arr","greedy","runMin"],
  moveZeroes:["arr","twoPtr","inPlace","partition"],
  productExceptSelf:["loop","arr","prefix"],
  pivotIndex:["loop","arr","prefix"],
  longestCommonPrefix:["loop","str","vertScan"],
  plusOne:["loop","arr","carry"],
  twoSum:["loop","arr","hashMap","complement"],
  isAnagram:["str","hashMap","freq","countCompare"],
  canConstruct:["str","hashMap","freq","needMap"],
  firstUniqChar:["str","hashMap","freq","twoPass"],
  groupAnagrams:["str","hashMap","sorting","grouping"],
  topKFrequent:["arr","hashMap","freq","bucket"],
  subarraySum:["arr","hashMap","prefix","prefixHash"],
  longestConsecutive:["arr","hashSet","seq"],
  twoSumSorted:["arr","twoPtr","sortedArr","complement","converge"],
  threeSum:["arr","twoPtr","sortedArr","sorting","dedupe"],
  sortedSquares:["arr","twoPtr","sortedArr","converge"],
  isPalindrome:["str","twoPtr","filterNorm"],
  maxArea:["arr","twoPtr","greedy","areaWH"],
  findMaxAverage:["arr","win","winFixed","runMin"],
  maxVowels:["str","win","winFixed"],
  lengthOfLongestSubstring:["str","win","winVar","hashSet"],
  characterReplacement:["str","win","winVar","freq","winCount"],
  minWindow:["str","win","winVar","hashMap","freq","needMap"],
  isValid:["str","stack"],
  removeAdjacentDuplicates:["str","stack"],
  evalRPN:["arr","stack","postfix"],
  dailyTemperatures:["arr","stack","monoStack"],
  largestRectangleArea:["arr","stack","monoStack","histSpan"],
  rotate:["matrix","inPlace","transpose"],
  transpose:["matrix","transpose","buildArr"],
  spiralOrder:["matrix","sim"],
  setZeroes:["matrix","inPlace","markers"],
  isValidSudoku:["matrix","hashSet","freq","boxKey"],
  exist:["matrix","backtrack","dfs","recursion"],
  numIslands:["matrix","grid","dfs","recursion","connComp"],
  floodFill:["matrix","grid","dfs","recursion","fill"],
  orangesRotting:["matrix","grid","bfs","queue","multiBfs"],
  shortestPath:["matrix","grid","bfs","queue","bfsDist"],
  merge:["arr","intervals","sorting"],
  levelOrder:["tree","treeBfs","queue"],
  maxDepth:["tree","treeDfs","recursion"],
  hasPathSum:["tree","treeDfs","recursion"],
  diameterOfBinaryTree:["tree","treeDfs","recursion","pathNode"],
  invertTree:["tree","treeDfs","recursion","mutate"],
  climbStairs:["recursion","dp1"],
  minCostClimbingStairs:["arr","dp1"],
  rob:["arr","dp1","nonAdj"],
  coinChange:["arr","dp1","unbounded"],
  lengthOfLIS:["arr","dp1","lisPatch"],
  uniquePaths:["matrix","dp1","dp2"],
  search:["arr","sortedArr","binSearch"],
  searchInsert:["arr","sortedArr","binSearch","insertPt"],
  mySqrt:["binSearch","converge"],
  searchRotated:["arr","sortedArr","binSearch","pivotHalf"],
  searchMatrix:["matrix","binSearch","flatIdx"],
  canFinish:["graph","topo","bfs","queue","indeg"],
};

// Ordered path (by fn).
export const LESSON_PATH = [
  "fizzBuzz","containsDuplicate","reverseString","singleNumber","missingNumber",
  "majorityElement","mergeSorted","removeDuplicates","maxSubArray","maxProfit",
  "moveZeroes","runningSum","productExceptSelf","pivotIndex","longestCommonPrefix","plusOne","twoSum",
  "isAnagram","canConstruct","firstUniqChar","groupAnagrams","topKFrequent","subarraySum",
  "longestConsecutive","twoSumSorted","sortedSquares","threeSum","isPalindrome","maxArea",
  "findMaxAverage","maxVowels","lengthOfLongestSubstring","characterReplacement","minWindow",
  "isValid","removeAdjacentDuplicates","evalRPN","dailyTemperatures","largestRectangleArea",
  "transpose","rotate","spiralOrder","setZeroes","isValidSudoku",
  "exist","numIslands","floodFill","orangesRotting","shortestPath","merge",
  "levelOrder","maxDepth","hasPathSum","diameterOfBinaryTree","invertTree",
  "climbStairs","minCostClimbingStairs","rob","coinChange","lengthOfLIS","uniquePaths",
  "search","searchInsert","searchRotated","searchMatrix","mySqrt","canFinish",
];

const lbl = (t) => CONCEPT_LABEL[t] || t;

// Per-step metadata: what you already know (carried), what's new this step,
// what it shares directly with the previous step, and whether it opens a module.
export function buildPathMeta() {
  const seen = new Set();
  return LESSON_PATH.map((fn, i) => {
    const tags = PROBLEM_TAGS[fn] || [];
    const prev = i > 0 ? (PROBLEM_TAGS[LESSON_PATH[i - 1]] || []) : [];
    const carried = tags.filter((t) => seen.has(t));
    const fresh = tags.filter((t) => !seen.has(t));
    const shared = tags.filter((t) => prev.includes(t));
    tags.forEach((t) => seen.add(t));
    return {
      fn, index: i,
      tags,
      knownLabels: carried.map(lbl),
      newLabels: fresh.map(lbl),
      sharedPrevLabels: shared.map(lbl),
      buildsOnPrev: i > 0 && shared.length > 0,
      isModuleStart: i > 0 && shared.length === 0,
    };
  });
}

// fn -> position in path (1-based) for quick lookup / sidebar ordering.
export const PATH_INDEX = LESSON_PATH.reduce((m, fn, i) => ((m[fn] = i), m), {});

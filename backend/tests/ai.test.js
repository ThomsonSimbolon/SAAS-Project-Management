/**
 * AI Service Unit Tests (Fitur 06 — PRD-Fitur-06-AI-Task-Assistant-Flowchart.md)
 *
 * Tests helper functions in ai.service.js:
 * - fuzzyMatchAssignee
 * - generateMermaidFlowchart
 * - detectCircularDependency
 * - estimateCost
 * - sanitizeInput
 */

import {
  fuzzyMatchAssignee,
  generateMermaidFlowchart,
  detectCircularDependency,
  estimateCost,
} from '../src/services/ai.service.js';

describe('AI Service', () => {
  describe('fuzzyMatchAssignee', () => {
    const members = [
      { id: 'user-1', name: 'John Doe' },
      { id: 'user-2', name: 'Jane Smith' },
      { id: 'user-3', name: 'Ahmad Wijaya' },
      { id: 'user-4', name: 'Dhiya Rahman' },
    ];

    it('should return null for null/undefined name', () => {
      expect(fuzzyMatchAssignee(null, members)).toBeNull();
      expect(fuzzyMatchAssignee(undefined, members)).toBeNull();
      expect(fuzzyMatchAssignee('', members)).toBeNull();
    });

    it('should return null for empty members array', () => {
      expect(fuzzyMatchAssignee('John', [])).toBeNull();
      expect(fuzzyMatchAssignee('John', null)).toBeNull();
    });

    it('should exact match (case insensitive)', () => {
      expect(fuzzyMatchAssignee('john doe', members)).toBe('user-1');
      expect(fuzzyMatchAssignee('JOHN DOE', members)).toBe('user-1');
      expect(fuzzyMatchAssignee('John Doe', members)).toBe('user-1');
    });

    it('should partial match - contains', () => {
      expect(fuzzyMatchAssignee('john', members)).toBe('user-1');
      expect(fuzzyMatchAssignee('Doe', members)).toBe('user-1');
      expect(fuzzyMatchAssignee('Jane', members)).toBe('user-2');
    });

    it('should partial match - word matching', () => {
      expect(fuzzyMatchAssignee('Ahmad', members)).toBe('user-3');
      expect(fuzzyMatchAssignee('Wijaya', members)).toBe('user-3');
      expect(fuzzyMatchAssignee('Dhiya', members)).toBe('user-4');
    });

    it('should return first match when multiple partial matches exist', () => {
      const membersWithDuplicate = [
        { id: 'user-1', name: 'John Doe' },
        { id: 'user-2', name: 'John Smith' },
      ];
      const result = fuzzyMatchAssignee('john', membersWithDuplicate);
      expect(result).toBe('user-1'); // First match wins
    });

    it('should return null when no match found', () => {
      expect(fuzzyMatchAssignee('Nobody', members)).toBeNull();
      expect(fuzzyMatchAssignee('xyz123', members)).toBeNull();
    });
  });

  describe('generateMermaidFlowchart', () => {
    it('should return empty placeholder for null/undefined tasks', () => {
      expect(generateMermaidFlowchart(null)).toBe('flowchart TD\n  empty["No tasks to display"]');
      expect(generateMermaidFlowchart(undefined)).toBe('flowchart TD\n  empty["No tasks to display"]');
    });

    it('should return empty placeholder for empty array', () => {
      const result = generateMermaidFlowchart([]);
      expect(result).toBe('flowchart TD\n  empty["No tasks to display"]');
    });

    it('should generate valid syntax for single task', () => {
      const tasks = [{ title: 'Task 1', priority: 'medium' }];
      const result = generateMermaidFlowchart(tasks);
      expect(result).toContain('flowchart TD');
      expect(result).toContain('T0["Task 1"]');
    });

    it('should escape special characters in titles', () => {
      const tasks = [
        { title: 'Task with "quotes"', priority: 'medium' },
        { title: 'Task with \\ backslash', priority: 'low' },
      ];
      const result = generateMermaidFlowchart(tasks);
      expect(result).toContain('T0["Task with \\"quotes\\""]');
      expect(result).toContain('T1["Task with \\\\ backslash"]');
    });

    it('should add priority markers for urgent and high priority', () => {
      const tasks = [
        { title: 'Urgent Task', priority: 'urgent' },
        { title: 'High Task', priority: 'high' },
        { title: 'Medium Task', priority: 'medium' },
        { title: 'Low Task', priority: 'low' },
      ];
      const result = generateMermaidFlowchart(tasks);
      expect(result).toContain('🚨');
      expect(result).toContain('⚠️');
      expect(result).toContain('T2["Medium Task"]');
      expect(result).toContain('T3["Low Task"]');
    });

    it('should generate edges for dependencies', () => {
      const tasks = [
        { title: 'Task 1', priority: 'medium', dependsOnIndices: [] },
        { title: 'Task 2', priority: 'medium', dependsOnIndices: [0] },
        { title: 'Task 3', priority: 'medium', dependsOnIndices: [1] },
      ];
      const result = generateMermaidFlowchart(tasks);
      expect(result).toContain('T0 --> T1');
      expect(result).toContain('T1 --> T2');
    });

    it('should ignore invalid dependency indices', () => {
      const tasks = [
        { title: 'Task 1', priority: 'medium', dependsOnIndices: [5, 10] }, // Invalid indices
        { title: 'Task 2', priority: 'medium', dependsOnIndices: [-1] }, // Negative index
        { title: 'Task 3', priority: 'medium', dependsOnIndices: [0] }, // Self-reference
      ];
      const result = generateMermaidFlowchart(tasks);
      expect(result).not.toContain('T0 --> T0'); // No self-reference
      // Only valid dependency should be rendered
      expect(result).toContain('T0 --> T2');
    });

    it('should handle complex dependency graph', () => {
      const tasks = [
        { title: 'Design', priority: 'high', dependsOnIndices: [] },
        { title: 'Development', priority: 'high', dependsOnIndices: [0] },
        { title: 'Testing', priority: 'medium', dependsOnIndices: [1] },
        { title: 'Documentation', priority: 'low', dependsOnIndices: [0] },
        { title: 'Deployment', priority: 'medium', dependsOnIndices: [2, 3] },
      ];
      const result = generateMermaidFlowchart(tasks);
      expect(result).toContain('T0 --> T1');
      expect(result).toContain('T1 --> T2');
      expect(result).toContain('T0 --> T3');
      expect(result).toContain('T2 --> T4');
      expect(result).toContain('T3 --> T4');
    });
  });

  describe('detectCircularDependency', () => {
    it('should return false for null/undefined tasks', () => {
      expect(detectCircularDependency(null)).toBe(false);
      expect(detectCircularDependency(undefined)).toBe(false);
    });

    it('should return false for empty array', () => {
      expect(detectCircularDependency([])).toBe(false);
    });

    it('should return false for tasks with no dependencies', () => {
      const tasks = [
        { dependsOnIndices: [] },
        { dependsOnIndices: [] },
        { dependsOnIndices: [] },
      ];
      expect(detectCircularDependency(tasks)).toBe(false);
    });

    it('should return false for linear dependency chain', () => {
      const tasks = [
        { dependsOnIndices: [] },
        { dependsOnIndices: [0] },
        { dependsOnIndices: [1] },
        { dependsOnIndices: [2] },
      ];
      expect(detectCircularDependency(tasks)).toBe(false);
    });

    it('should return false for valid DAG (diamond pattern)', () => {
      const tasks = [
        { dependsOnIndices: [] },
        { dependsOnIndices: [0] },
        { dependsOnIndices: [0] },
        { dependsOnIndices: [1, 2] },
      ];
      expect(detectCircularDependency(tasks)).toBe(false);
    });

    it('should return true for simple circular dependency (A -> B -> A)', () => {
      const tasks = [
        { dependsOnIndices: [1] }, // Task 0 depends on Task 1
        { dependsOnIndices: [0] }, // Task 1 depends on Task 0
      ];
      expect(detectCircularDependency(tasks)).toBe(true);
    });

    it('should return true for self-reference', () => {
      const tasks = [
        { dependsOnIndices: [0] }, // Task 0 depends on itself
      ];
      expect(detectCircularDependency(tasks)).toBe(true);
    });

    it('should return true for cycle in larger graph', () => {
      const tasks = [
        { dependsOnIndices: [1] },
        { dependsOnIndices: [2] },
        { dependsOnIndices: [0] }, // Creates cycle: 0 -> 1 -> 2 -> 0
      ];
      expect(detectCircularDependency(tasks)).toBe(true);
    });

    it('should return true for indirect cycle', () => {
      const tasks = [
        { dependsOnIndices: [] },
        { dependsOnIndices: [4] }, // Creates cycle: 1 -> 2 -> 3 -> 4 -> 1
        { dependsOnIndices: [1] },
        { dependsOnIndices: [2] },
        { dependsOnIndices: [3] },
      ];
      expect(detectCircularDependency(tasks)).toBe(true);
    });
  });

  describe('estimateCost', () => {
    it('should return 0 for zero tokens', () => {
      expect(estimateCost(0, 0)).toBe(0);
    });

    it('should calculate input cost correctly', () => {
      // $0.30 per 1M input tokens
      // 1M tokens = $0.30
      expect(estimateCost(1000000, 0)).toBeCloseTo(0.30, 5);
      // 500K tokens = $0.15
      expect(estimateCost(500000, 0)).toBeCloseTo(0.15, 5);
    });

    it('should calculate output cost correctly', () => {
      // $0.60 per 1M output tokens
      expect(estimateCost(0, 1000000)).toBeCloseTo(0.60, 5);
      expect(estimateCost(0, 500000)).toBeCloseTo(0.30, 5);
    });

    it('should calculate combined input + output cost correctly', () => {
      // 1M input + 1M output = $0.30 + $0.60 = $0.90
      expect(estimateCost(1000000, 1000000)).toBeCloseTo(0.90, 5);
      // 500K input + 250K output = $0.15 + $0.15 = $0.30
      expect(estimateCost(500000, 250000)).toBeCloseTo(0.30, 5);
    });

    it('should handle small token counts', () => {
      // 1000 tokens = $0.00030 input + $0.00060 output = $0.00090
      expect(estimateCost(1000, 1000)).toBeCloseTo(0.0009, 6);
    });

    it('should handle fractional costs', () => {
      // 100 tokens ~= $0.00009
      const result = estimateCost(100, 100);
      expect(result).toBeGreaterThan(0);
      expect(result).toBeLessThan(0.001);
    });
  });
});

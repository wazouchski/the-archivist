/**
 * Safe file handling utilities
 * Provides path validation and restricted file operations
 * In the browser context, this handles virtual file operations via IndexedDB
 */

import { isPathSafe, isExtensionAllowed } from './security.js';

// Approved base directories for file operations
const APPROVED_DIRECTORIES = [
  '/archive/',
  '/downloads/',
  '/content/'
];

/**
 * Validate that a file path is within approved directories
 * @param {string} filePath - Path to validate
 * @returns {boolean} True if path is within approved area
 */
export function isInApprovedDirectory(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  
  // Normalize the path
  const normalized = normalizePath(filePath);
  
  // Check path safety first
  if (!isPathSafe(normalized)) return false;
  
  // Check if within approved directories
  return APPROVED_DIRECTORIES.some(dir => normalized.startsWith(dir));
}

/**
 * Normalize a file path - remove double slashes, resolve relative components
 * @param {string} filePath - Path to normalize
 * @returns {string} Normalized path
 */
export function normalizePath(filePath) {
  if (!filePath || typeof filePath !== 'string') return '';
  
  // Replace backslashes with forward slashes
  let normalized = filePath.replace(/\\/g, '/');
  
  // Remove double slashes (except protocol)
  normalized = normalized.replace(/([^:])\/\//g, '$1/');
  
  // Ensure starts with /
  if (!normalized.startsWith('/') && !normalized.startsWith('http')) {
    normalized = '/' + normalized;
  }
  
  return normalized;
}

/**
 * Store content in browser storage (IndexedDB)
 * @param {string} path - Virtual path for the content
 * @param {string} content - Content to store
 * @returns {Promise<boolean>} Success status
 */
export async function storeContent(path, content) {
  if (!path || !content) return false;
  
  const normalized = normalizePath(path);
  
  // Validate path safety
  if (!isPathSafe(normalized)) {
    console.error('Path traversal attempt blocked:', path);
    return false;
  }
  
  try {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('sacred_texts_files', 1);
      
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains('files')) {
          db.createObjectStore('files');
        }
      };
      
      request.onsuccess = (event) => {
        const db = event.target.result;
        const tx = db.transaction('files', 'readwrite');
        const store = tx.objectStore('files');
        store.put({ content, timestamp: Date.now() }, normalized);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(false);
      };
      
      request.onerror = () => reject(false);
    });
  } catch (error) {
    console.error('Error storing content:', error);
    return false;
  }
}

/**
 * Retrieve content from browser storage
 * @param {string} path - Virtual path of the content
 * @returns {Promise<string|null>} Content or null if not found
 */
export async function retrieveContent(path) {
  if (!path) return null;
  
  const normalized = normalizePath(path);
  
  // Validate path safety
  if (!isPathSafe(normalized)) {
    console.error('Path traversal attempt blocked:', path);
    return null;
  }
  
  try {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('sacred_texts_files', 1);
      
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains('files')) {
          db.createObjectStore('files');
        }
      };
      
      request.onsuccess = (event) => {
        const db = event.target.result;
        const tx = db.transaction('files', 'readonly');
        const store = tx.objectStore('files');
        const getRequest = store.get(normalized);
        getRequest.onsuccess = () => {
          const result = getRequest.result;
          resolve(result ? result.content : null);
        };
        getRequest.onerror = () => resolve(null);
      };
      
      request.onerror = () => resolve(null);
    });
  } catch (error) {
    console.error('Error retrieving content:', error);
    return null;
  }
}

/**
 * Validate a file before processing
 * @param {string} filename - Name of the file
 * @param {number} size - Size in bytes
 * @returns {{valid: boolean, error: string|null}}
 */
export function validateFile(filename, size) {
  // Check extension
  if (!isExtensionAllowed(filename)) {
    return { valid: false, error: 'File type not allowed. Only .htm, .html, and .txt files are accepted.' };
  }
  
  // Check size (max 5MB)
  const MAX_SIZE = 5 * 1024 * 1024;
  if (size > MAX_SIZE) {
    return { valid: false, error: 'File too large. Maximum size is 5MB.' };
  }
  
  // Check filename for dangerous patterns
  if (!isPathSafe(filename)) {
    return { valid: false, error: 'Invalid filename detected.' };
  }
  
  return { valid: true, error: null };
}

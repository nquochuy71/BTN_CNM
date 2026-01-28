#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script để xóa các worktree sau khi đã gộp code
"""

import os
import sys
import shutil
from pathlib import Path

# Set UTF-8 encoding for Windows
if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8')

# Worktree chính (giữ lại)
MAIN_WORKTREE = Path(__file__).parent
WORKTREES_DIR = MAIN_WORKTREE.parent

# Các worktree cần xóa
WORKTREES_TO_REMOVE = ['dbn', 'ket', 'mqn', 'owk', 'mlj', 'pty', 'isa', 'fgx', 'tod', 'pxq', 'mir', 'cxo']

def remove_worktree(worktree_name):
    """Xóa một worktree"""
    worktree_path = WORKTREES_DIR / worktree_name
    
    if not worktree_path.exists():
        print(f"[!] Worktree '{worktree_name}' khong ton tai, bo qua")
        return False
    
    try:
        # Xóa thư mục worktree
        print(f"[DELETE] Dang xoa worktree: {worktree_name}")
        shutil.rmtree(worktree_path)
        print(f"  [OK] Da xoa: {worktree_name}")
        return True
    except Exception as e:
        print(f"  [ERROR] Loi khi xoa {worktree_name}: {e}")
        return False

def main():
    print("=" * 60)
    print("XOA CAC WORKTREE KHONG CAN THIET")
    print(f"Worktree chinh (giu lai): {MAIN_WORKTREE.name}")
    print("=" * 60)
    
    print("\nCac worktree se bi xoa:")
    for wt in WORKTREES_TO_REMOVE:
        wt_path = WORKTREES_DIR / wt
        if wt_path.exists():
            print(f"  - {wt}")
    
    confirm = input("\n[CONFIRM] Ban co chac chan muon xoa cac worktree nay? (yes/no): ")
    if confirm.lower() != 'yes':
        print("[CANCEL] Da huy")
        return
    
    removed_count = 0
    for worktree_name in WORKTREES_TO_REMOVE:
        if remove_worktree(worktree_name):
            removed_count += 1
    
    print("\n" + "=" * 60)
    print(f"[SUCCESS] Da xoa {removed_count} worktree")
    print("=" * 60)
    
    print("\n[NOTE] Neu co worktree duoc quan ly boi git worktree,")
    print("   ban can chay lenh git de xoa chinh thuc:")
    print("   git worktree remove <path-to-worktree>")

if __name__ == "__main__":
    main()

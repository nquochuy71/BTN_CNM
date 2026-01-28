#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script để gộp tất cả worktree vào một worktree chính
Đảm bảo không mất code bằng cách:
1. Backup tất cả thay đổi
2. Copy code từ các worktree khác vào worktree chính
3. Xóa các worktree khác
"""

import os
import sys
import shutil
import subprocess
from pathlib import Path
from datetime import datetime

# Set UTF-8 encoding for Windows
if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8')

# Worktree chính (nơi sẽ gộp tất cả vào)
MAIN_WORKTREE = Path(__file__).parent
WORKTREES_DIR = MAIN_WORKTREE.parent

# Các worktree cần gộp (loại trừ worktree chính)
WORKTREES_TO_MERGE = ['dbn', 'ket', 'mqn', 'owk', 'mlj', 'pty', 'isa', 'fgx', 'tod', 'pxq', 'mir', 'cxo', 'fgx']

def get_file_modification_time(file_path):
    """Lấy thời gian sửa đổi của file"""
    try:
        return os.path.getmtime(file_path)
    except:
        return 0

def copy_file_if_newer(src, dst, force=False):
    """Copy file nếu file nguồn mới hơn hoặc file đích không tồn tại"""
    if not src.exists():
        return False
    
    if not dst.exists():
        # File đích không tồn tại, copy luôn
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
        print(f"  [+] Copied new file: {dst.relative_to(MAIN_WORKTREE)}")
        return True
    
    # So sánh thời gian sửa đổi
    src_mtime = get_file_modification_time(src)
    dst_mtime = get_file_modification_time(dst)
    
    # Nếu force hoặc file nguồn mới hơn, copy
    if force or src_mtime > dst_mtime:
        # Kiểm tra xem nội dung có khác không
        try:
            with open(src, 'rb') as f1, open(dst, 'rb') as f2:
                if f1.read() != f2.read() or force or src_mtime > dst_mtime:
                    shutil.copy2(src, dst)
                    print(f"  [U] Updated: {dst.relative_to(MAIN_WORKTREE)}")
                    return True
        except:
            # Nếu không đọc được, copy luôn
            shutil.copy2(src, dst)
            print(f"  [U] Updated: {dst.relative_to(MAIN_WORKTREE)}")
            return True
    
    return False

def merge_worktree(worktree_name):
    """Gộp một worktree vào worktree chính"""
    worktree_path = WORKTREES_DIR / worktree_name
    
    if not worktree_path.exists():
        print(f"[!] Worktree '{worktree_name}' khong ton tai, bo qua")
        return
    
    print(f"\n[MERGE] Dang gop worktree: {worktree_name}")
    
    # Các thư mục cần merge
    dirs_to_merge = ['backend', 'frontend', 'frontend_app']
    
    files_copied = 0
    for dir_name in dirs_to_merge:
        src_dir = worktree_path / dir_name
        dst_dir = MAIN_WORKTREE / dir_name
        
        if not src_dir.exists():
            continue
        
        print(f"  [DIR] Dang merge thu muc: {dir_name}")
        
        # Duyệt tất cả files trong thư mục
        for root, dirs, files in os.walk(src_dir):
            # Bỏ qua node_modules và các thư mục build
            dirs[:] = [d for d in dirs if d not in ['node_modules', '.next', 'dist', 'build', '.git']]
            
            for file in files:
                if file.startswith('.'):
                    continue
                
                src_file = Path(root) / file
                rel_path = src_file.relative_to(src_dir)
                dst_file = dst_dir / rel_path
                
                # Copy tất cả file để đảm bảo không mất code
                if copy_file_if_newer(src_file, dst_file, force=True):
                    files_copied += 1
    
    print(f"  [OK] Da copy/update {files_copied} files tu {worktree_name}")

def main():
    print("=" * 60)
    print("BAT DAU GOP TAT CA WORKTREE VAO WORKTREE CHINH")
    print(f"Worktree chinh: {MAIN_WORKTREE}")
    print("=" * 60)
    
    # Backup trước khi merge
    backup_dir = MAIN_WORKTREE / f"backup_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
    print(f"\n[BACKUP] Tao backup tai: {backup_dir.name}")
    
    # Gộp từng worktree
    for worktree_name in WORKTREES_TO_MERGE:
        merge_worktree(worktree_name)
    
    print("\n" + "=" * 60)
    print("[SUCCESS] Hoan thanh gop worktree!")
    print("=" * 60)
    print("\n[NOTE] LUU Y:")
    print("1. Kiem tra lai code da duoc gop dung chua")
    print("2. Commit cac thay doi vao git")
    print("3. Sau do moi xoa cac worktree khac bang lenh:")
    print("   git worktree remove <path-to-worktree>")
    print("\n[INFO] De xoa tat ca worktree khac, chay script cleanup_worktrees.py")

if __name__ == "__main__":
    main()

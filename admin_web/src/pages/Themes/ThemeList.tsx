import React, { useState, useEffect } from 'react';
import {
  PageContainer,
  ProTable,
} from '@ant-design/pro-components';
import type { ProColumns } from '@ant-design/pro-components';
import { Button, Drawer, Form, Input, message, Popconfirm, Tag, Radio, ColorPicker, Upload, Spin, Popover, Slider } from 'antd';
import {
  PlusOutlined,
  DeleteOutlined,
  EditOutlined,
  UploadOutlined,
  CloudUploadOutlined,
  CheckCircleOutlined,
  SyncOutlined,
  BgColorsOutlined,
  PictureOutlined,
  SwapOutlined,
  ArrowRightOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  ArrowLeftOutlined
} from '@ant-design/icons';
import { themeApi } from '../../api/theme.api';
import type { ThemeDto } from '../../api/theme.api';
import Picker from '@emoji-mart/react';
import data from '@emoji-mart/data';
import { init } from 'emoji-mart';

init({ data });

const COMMON_STYLES = {
  activeTab: {
    flex: 1,
    padding: '12px 0',
    textAlign: 'center' as const,
    cursor: 'pointer',
    fontWeight: 700,
    color: '#0068ff',
    fontSize: 14,
    borderBottom: '3px solid #0068ff',
    transition: 'all 0.2s',
    background: '#fff'
  },
  inactiveTab: {
    flex: 1,
    padding: '12px 0',
    textAlign: 'center' as const,
    cursor: 'pointer',
    fontWeight: 500,
    color: '#7589a3',
    fontSize: 14,
    borderBottom: '3px solid transparent',
    transition: 'all 0.2s',
    background: '#f8f9fa'
  }
};

const ThemeListPage: React.FC = () => {
  const [data, setData] = useState<ThemeDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [form] = Form.useForm();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [bgType, setBgType] = useState<'solid' | 'gradient' | 'upload'>('solid');
  const [bgAngle, setBgAngle] = useState(135);
  const [gradientColor1, setGradientColor1] = useState('#667eea');
  const [gradientColor2, setGradientColor2] = useState('#764ba2');
  const [gradientStop, setGradientStop] = useState(50);
  const [uploadingBg, setUploadingBg] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiTab, setEmojiTab] = useState<'STICKER' | 'EMOJI'>('EMOJI');

  // New state for staging and preview
  const [pendingFile, setPendingFile] = useState<any>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUploaded, setIsUploaded] = useState(false);

  const COMMON_EMOJIS = [
    '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💖', '✨', '🔥', '🌟', '💥', '💦', '💨', '💫', '🎉',
    '😀', '😂', '🤣', '😊', '😍', '😘', '🥰', '😎', '😜', '🤔', '😴', '😭', '😡', '🤯', '🥳', '🥺', '🤡', '👻',
    '👍', '👎', '👌', '✌️', '🤞', '🤝', '🙌', '👏', '💪', '🙏', '💯', '✅', '❌', '❤️‍🔥', '💔', '🚀', '🛸', '🚁',
    '🍎', '🍓', '🍒', '🍉', '🍕', '🍔', '🍟', '🍣', '🍦', '🍩', '🍺', '🥂', '🍹', '🍷', '☕', '⚽', '🏀', '🏈',
    '🐶', '🐱', '🐭', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐦', '🐤',
    '🎨', '🎬', '🎤', '🎧', '🎸', '🎹', '🥁', '🚗', '🚕', '🚙', '🚌', '🚎', '🏎️', '🚓', '🚑', '🚒', '🚐', '🚚',
    '🌈', '☀️', '⛅', '☁️', '⚡', '❄️', '🔥', '💧', '🌊', '🎄', '🎃', '🎁', '🎈', '🎊', '🎉', '🧸', '🔮', '🧿'
  ];

  const fetchThemes = async () => {
    try {
      setLoading(true);
      const res = await themeApi.getGlobalThemes();
      setData(res.data);
    } catch (error) {
      message.error('Lỗi khi tải danh sách chủ đề');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchThemes();
  }, []);

  const handleDelete = async (id: string) => {
    try {
      await themeApi.deleteTheme(id);
      message.success('Xóa chủ đề thành công');
      fetchThemes();
    } catch (e) {
      message.error('Lỗi khi xóa chủ đề');
    }
  };

  // Helper to build gradient CSS string
  // Uses CSS transition hint: the stop% shifts the midpoint of the smooth gradient
  // e.g. 70% means color1 dominates 70% of the space, but transition stays smooth
  const buildGradient = (angle: number, c1: string, c2: string, stop: number) =>
    `linear-gradient(${angle}deg, ${c1}, ${stop}%, ${c2})`;

  const handleEdit = (record: ThemeDto) => {
    setEditingId(record._id || null);
    form.setFieldsValue(record);
    if (record.background?.includes('url(')) {
      setBgType('upload');
    } else if (record.background?.includes('linear-gradient')) {
      setBgType('gradient');
      // Parse existing gradient colors and angle
      const angleMatch = record.background.match(/linear-gradient\((\d+)deg/);
      if (angleMatch) setBgAngle(parseInt(angleMatch[1]));
      const colorMatches = record.background.match(/#[a-fA-F0-9]{6}/g);
      if (colorMatches && colorMatches[0]) setGradientColor1(colorMatches[0]);
      if (colorMatches && colorMatches[1]) setGradientColor2(colorMatches[1]);
      // Parse existing color stop percentage
      const stopMatch = record.background.match(/#[a-fA-F0-9]{6}\s+(\d+)%/);
      setGradientStop(stopMatch ? parseInt(stopMatch[1]) : 50);
    } else {
      setBgType('solid');
    }
    setModalVisible(true);
  };

  const handleCreate = () => {
    setEditingId(null);
    form.resetFields();
    setBgType('solid');
    setBgAngle(135);
    setGradientColor1('#667eea');
    setGradientColor2('#764ba2');
    setGradientStop(50);
    setPendingFile(null);
    setPreviewUrl(null);
    setIsUploaded(false);
    setModalVisible(true);
  };

  const handleBeforeUpload = (file: File) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      setPreviewUrl(reader.result as string);
    };
    setPendingFile(file);
    setIsUploaded(false);
    return false; // Stop auto-upload
  };

  const handleManualUpload = async () => {
    if (!pendingFile) return;
    try {
      setUploadingBg(true);
      const res = await themeApi.uploadBackground(pendingFile);
      const imageUrl = res.data.url;
      form.setFieldValue('background', `url('${imageUrl}')`);
      setIsUploaded(true);
      message.success("Tải ảnh lên S3 thành công");
    } catch (err) {
      message.error("Lỗi khi tải ảnh lên S3");
    } finally {
      setUploadingBg(false);
    }
  };

  const handleRemovePending = () => {
    setPendingFile(null);
    setPreviewUrl(null);
    setIsUploaded(false);
    if (bgType === 'upload') form.setFieldValue('background', '');
  };

  const customUploadRequest = async (options: any) => {
    const { file, onSuccess, onError } = options;
    try {
      setUploadingBg(true);
      const res = await themeApi.uploadBackground(file);
      const imageUrl = res.data.url;
      // Set form value for background
      form.setFieldValue('background', `url('${imageUrl}')`);
      onSuccess("ok");
      message.success("Tải ảnh lên thành công");
    } catch (err) {
      onError(err);
      message.error("Lỗi khi tải ảnh lên");
    } finally {
      setUploadingBg(false);
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await form.getFieldsValue(); // Use getFieldsValue to bypass hard validation on hidden/empty background
      if (!values.name) {
        message.error("Vui lòng nhập tên Theme");
        return;
      }

      if (bgType === 'upload' && !pendingFile && !values.background) {
        message.error("Vui lòng chọn ảnh nền");
        return;
      }

      if (bgType === 'solid' && !values.background) {
        message.error("Vui lòng chọn màu sắc");
        return;
      }

      if (bgType === 'gradient') {
        values.background = buildGradient(bgAngle, gradientColor1, gradientColor2, gradientStop);
      }

      setSubmitting(true);

      // Auto-upload if there's a pending file that hasn't been uploaded yet
      if (bgType === 'upload' && pendingFile && !isUploaded) {
        try {
          const res = await themeApi.uploadBackground(pendingFile);
          const imageUrl = res.data.url;
          values.background = `url('${imageUrl}')`;
          setIsUploaded(true);
        } catch (err) {
          message.error("Lỗi khi tải ảnh lên S3 hệ thống");
          setSubmitting(false);
          return;
        }
      }

      if (editingId) {
        await themeApi.updateTheme(editingId, values);
        message.success('Cập nhật chủ đề thành công');
      } else {
        await themeApi.createTheme({ ...values, isGlobal: true });
        message.success('Tạo chủ đề thành công');
      }
      setModalVisible(false);
      fetchThemes();
    } catch (error) {
      console.error(error);
    } finally {
      setSubmitting(false);
    }
  };

  const columns: ProColumns<ThemeDto>[] = [
    {
      title: 'BIỂU TƯỢNG',
      dataIndex: 'icon',
      key: 'icon',
      align: 'left',
      width: 120,
      render: (dom) => (
        <div style={{
          width: 52,
          height: 52,
          borderRadius: 14,
          background: '#F8FAFC',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 28,
          border: '1px solid #E2E8F0',
          boxShadow: '0 2px 4px rgba(0,0,0,0.02)'
        }}>
          {dom}
        </div>
      ),
    },
    {
      title: 'TÊN THEME',
      dataIndex: 'name',
      key: 'name',
      render: (dom, record) => (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontWeight: 700, fontSize: 15, color: '#0F172A' }}>{dom}</span>
          <span style={{ fontSize: 12, color: '#64748B' }}>Mã định danh: {record._id?.slice(-8).toUpperCase()}</span>
        </div>
      ),
    },
    {
      title: 'HÌNH NỀN / MÀU SẮC',
      dataIndex: 'background',
      key: 'background',
      render: (dom) => {
        const bgValue = dom as string;
        const isImage = bgValue?.includes('url(');

        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <Popover
              content={
                <div style={{ padding: '4px' }}>
                  <div style={{
                    width: 240,
                    height: 140,
                    borderRadius: 10,
                    background: bgValue,
                    border: '1px solid #E2E8F0',
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                  }} />
                  <div style={{
                    marginTop: 10,
                    fontSize: 11,
                    fontFamily: 'monospace',
                    color: '#64748B',
                    maxWidth: 240,
                    wordBreak: 'break-all',
                    background: '#F1F5F9',
                    padding: '4px 8px',
                    borderRadius: 4
                  }}>
                    {bgValue}
                  </div>
                </div>
              }
              title={null}
            // padding={0}
            >
              <div
                style={{
                  width: 80,
                  height: 48,
                  borderRadius: 8,
                  border: '1px solid #E2E8F0',
                  background: bgValue,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                  transition: 'all 0.2s',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
                }}
                onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.05)'}
                onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
              />
            </Popover>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <Tag color={isImage ? "blue" : "purple"} style={{ border: 'none', margin: 0, fontWeight: 500, width: 'fit-content' }}>
                {isImage ? "HÌNH ẢNH S3" : "MÀU / GRADIENT"}
              </Tag>
              <span style={{ fontSize: 11, color: '#94A3B8' }}>{isImage ? 'Hậu cảnh tùy chọn' : 'Nền sắc độ'}</span>
            </div>
          </div>
        );
      },
    },
    {
      title: 'THAO TÁC',
      valueType: 'option',
      key: 'option',
      align: 'left',
      width: 180,
      render: (text, record) => [
        <Button
          key="edit"
          type="text"
          icon={<EditOutlined style={{ color: '#2563EB' }} />}
          onClick={() => handleEdit(record)}
          style={{ background: '#EFF6FF', borderRadius: 8, color: '#2563EB', fontWeight: 500 }}
        >
          Sửa
        </Button>,
        <Popconfirm
          key="delete"
          title="Xóa chủ đề?"
          description="Hành động này không thể hoàn tác."
          onConfirm={() => handleDelete(record._id!)}
          okText="Xóa luôn"
          cancelText="Bỏ qua"
          okButtonProps={{ danger: true }}
        >
          <Button type="text" danger icon={<DeleteOutlined />} style={{ background: '#FEF2F2', borderRadius: 8, fontWeight: 500 }}>
            Xóa
          </Button>
        </Popconfirm>,
      ],
    },
  ];

  return (
    <PageContainer title="Quản lý Theme Hệ thống">
      <ProTable<ThemeDto>
        headerTitle="Danh sách Theme Mặc định"
        rowKey="_id"
        search={false}
        options={{
          reload: { tooltip: 'Làm mới' },
          density: { tooltip: 'Mật độ hiển thị' },
          setting: { tooltip: 'Cài đặt cột' },
        }}
        loading={loading}
        dataSource={data}
        columns={columns}
        pagination={{
          pageSize: 6,
          showSizeChanger: true,
          style: { paddingRight: 24, paddingBottom: 24, marginTop: 16 },
          position: ['bottomRight']
        }}
        scroll={{ x: 800 }}
        toolBarRender={() => [
          <Button
            key="button"
            icon={<PlusOutlined />}
            type="primary"
            onClick={handleCreate}
            style={{ borderRadius: 6, height: 38, display: 'flex', alignItems: 'center' }}
          >
            Thêm mới
          </Button>,
        ]}
        tableStyle={{
          background: '#fff',
          borderRadius: 16,
          overflow: 'hidden',
          padding: '12px 0'
        }}
        cardProps={{
          bodyStyle: { padding: '8px 24px 24px 24px' },
          style: { borderRadius: 16, boxShadow: '0 4px 20px rgba(0,0,0,0.05)', border: '1px solid #F1F5F9' }
        }}
      />

      <Drawer
        title={editingId ? 'Chỉnh sửa Theme' : 'Tạo Theme Mới'}
        open={modalVisible}
        onClose={() => setModalVisible(false)}
        destroyOnClose
        width={500}
        placement="right"
        footer={
          <div style={{ textAlign: 'left' }}>
            <Button onClick={() => setModalVisible(false)} style={{ marginRight: 8 }}>
              Hủy
            </Button>
            <Button
              onClick={handleSubmit}
              type="primary"
              loading={submitting}
              disabled={!bgType || (bgType === 'upload' && !pendingFile && !form.getFieldValue('background'))}
            >
              {submitting ? 'Đang xử lý...' : 'OK'}
            </Button>
          </div>
        }
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="Tên Theme" rules={[{ required: true }]}>
            <Input placeholder="Nhập tên..." />
          </Form.Item>
          <Form.Item label="Biểu tượng (Emoji)" required>
            <Popover
              content={
                <div style={{ width: 370, display: 'flex', flexDirection: 'column', background: '#fff', borderRadius: 12, overflow: 'hidden', boxShadow: '0 8px 30px rgba(0,0,0,0.12)' }}>
                  <div style={{ display: 'flex', borderBottom: '1px solid #dce0e3' }}>
                    <div
                      onClick={() => setEmojiTab('STICKER')}
                      style={emojiTab === 'STICKER' ? COMMON_STYLES.activeTab : COMMON_STYLES.inactiveTab}
                    >
                      NHÃN DÁN
                    </div>
                    <div
                      onClick={() => setEmojiTab('EMOJI')}
                      style={emojiTab === 'EMOJI' ? COMMON_STYLES.activeTab : COMMON_STYLES.inactiveTab}
                    >
                      BIỂU TƯỢNG
                    </div>
                  </div>

                  <div style={{ flex: 1, padding: '0 4px' }}>
                    {emojiTab === 'EMOJI' ? (
                      <div style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
                        <Picker
                          data={data}
                          onEmojiSelect={(emoji: any) => {
                            form.setFieldValue('icon', emoji.native);
                            setEmojiOpen(false);
                          }}
                          locale="vi"
                          theme="light"
                          previewPosition="none"
                          skinTonePosition="none"
                          navPosition="bottom"
                          perLine={8}
                          emojiSize={36}
                          emojiButtonSize={44}
                          maxFrequentRows={0}
                          searchPosition="none"
                          set="native"
                          width="100%"
                        />
                      </div>
                    ) : (
                      <div style={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94A3B8' }}>
                        <span>Nhãn dán sẽ được cập nhật sau</span>
                      </div>
                    )}
                  </div>
                </div>
              }
              trigger="click"
              open={emojiOpen}
              onOpenChange={setEmojiOpen}
              placement="bottomLeft"
              overlayInnerStyle={{ padding: 0 }}
            >
              <div>
                <Form.Item name="icon" noStyle rules={[{ required: true }]}>
                  <Input readOnly placeholder="Nhấn để chọn Biểu tượng" style={{ cursor: 'pointer', fontSize: 18, height: 45, borderRadius: 8 }} />
                </Form.Item>
              </div>
            </Popover>
          </Form.Item>
          <Form.Item label="Chế độ hình nền">
            <Radio.Group
              value={bgType}
              onChange={e => {
                setBgType(e.target.value);
                if (e.target.value === 'gradient') {
                  form.setFieldValue('background', buildGradient(bgAngle, gradientColor1, gradientColor2, gradientStop));
                }
              }}
              buttonStyle="solid"
              style={{ width: '100%' }}
            >
              <Radio.Button value="solid" style={{ width: '33.33%', textAlign: 'center' }}><BgColorsOutlined /> Đơn sắc</Radio.Button>
              <Radio.Button value="gradient" style={{ width: '33.33%', textAlign: 'center' }}><SwapOutlined /> Chuyển sắc</Radio.Button>
              <Radio.Button value="upload" style={{ width: '33.33%', textAlign: 'center' }}><PictureOutlined /> Hình ảnh</Radio.Button>
            </Radio.Group>
          </Form.Item>

          {/* === CHẾ ĐỘ ĐƠN SẮC === */}
          {bgType === 'solid' && (
            <Form.Item
              name="background"
              label="Chọn màu nền"
              getValueFromEvent={(color) => typeof color === 'string' ? color : color?.toHexString?.() || color}
            >
              <ColorPicker showText format="hex" style={{ width: '100%' }} />
            </Form.Item>
          )}

          {/* === CHẾ ĐỘ CHUYỂN SẮC === */}
          {bgType === 'gradient' && (
            <>
              <Form.Item label="Chọn 2 màu">
                <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 12, color: '#64748B', marginBottom: 6 }}>Màu bắt đầu</div>
                    <ColorPicker
                      value={gradientColor1}
                      onChange={(color) => {
                        const hex = color.toHexString();
                        setGradientColor1(hex);
                        form.setFieldValue('background', buildGradient(bgAngle, hex, gradientColor2, gradientStop));
                      }}
                      showText
                      format="hex"
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div style={{ fontSize: 16, color: '#CBD5E1', marginTop: 22 }}><ArrowRightOutlined /></div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 12, color: '#64748B', marginBottom: 6 }}>Màu kết thúc</div>
                    <ColorPicker
                      value={gradientColor2}
                      onChange={(color) => {
                        const hex = color.toHexString();
                        setGradientColor2(hex);
                        form.setFieldValue('background', buildGradient(bgAngle, gradientColor1, hex, gradientStop));
                      }}
                      showText
                      format="hex"
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>
              </Form.Item>

              <Form.Item label={`Tỉ lệ màu: ${gradientStop}% — ${100 - gradientStop}%`}>
                <div style={{ padding: '0 4px' }}>
                  <Slider
                    min={10}
                    max={90}
                    value={gradientStop}
                    onChange={(val) => {
                      setGradientStop(val);
                      form.setFieldValue('background', buildGradient(bgAngle, gradientColor1, gradientColor2, val));
                    }}
                    tooltip={{ formatter: (val?: number) => `${val ?? 50}% / ${100 - (val ?? 50)}%` }}
                    styles={{ track: { background: gradientColor1 }, rail: { background: gradientColor2 } }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: -4 }}>
                    <span style={{ fontSize: 11, color: '#64748B' }}>Màu 1: {gradientStop}%</span>
                    <span style={{ fontSize: 11, color: '#64748B' }}>Màu 2: {100 - gradientStop}%</span>
                  </div>
                </div>
              </Form.Item>

              <Form.Item label="Hướng đổ màu">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {[
                    { angle: 0, label: <ArrowUpOutlined /> },
                    { angle: 45, label: <ArrowUpOutlined style={{ rotate: '45deg' }} /> },
                    { angle: 90, label: <ArrowRightOutlined /> },
                    { angle: 135, label: <ArrowRightOutlined style={{ rotate: '45deg' }} /> },
                    { angle: 180, label: <ArrowDownOutlined /> },
                    { angle: 225, label: <ArrowDownOutlined style={{ rotate: '45deg' }} /> },
                    { angle: 270, label: <ArrowLeftOutlined /> },
                    { angle: 315, label: <ArrowUpOutlined style={{ rotate: '-45deg' }} /> },
                  ].map(({ angle, label }) => (
                    <div
                      key={angle}
                      onClick={() => {
                        setBgAngle(angle);
                        form.setFieldValue('background', buildGradient(angle, gradientColor1, gradientColor2, gradientStop));
                      }}
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 10,
                        background: buildGradient(angle, gradientColor1, gradientColor2, gradientStop),
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 18,
                        color: '#fff',
                        textShadow: '0 1px 3px rgba(0,0,0,0.4)',
                        border: bgAngle === angle ? '3px solid #2563EB' : '2px solid #E2E8F0',
                        transition: 'all 0.15s ease',
                        transform: bgAngle === angle ? 'scale(1.1)' : 'scale(1)',
                        boxShadow: bgAngle === angle ? '0 0 0 3px rgba(37,99,235,0.2)' : 'none'
                      }}
                    >
                      {label}
                    </div>
                  ))}
                </div>
              </Form.Item>

              {/* Live Preview */}
              <Form.Item label="Xem trước">
                <div style={{
                  width: '100%',
                  height: 80,
                  borderRadius: 12,
                  background: buildGradient(bgAngle, gradientColor1, gradientColor2, gradientStop),
                  boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                  border: '1px solid #E2E8F0',
                  transition: 'background 0.3s ease'
                }} />
                <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 6 }}>
                  {buildGradient(bgAngle, gradientColor1, gradientColor2, gradientStop)}
                </div>
              </Form.Item>

              {/* Hidden field to store the value */}
              <Form.Item name="background" hidden>
                <Input />
              </Form.Item>
            </>
          )}

          {/* === CHẾ ĐỘ HÌNH ẢNH S3 === */}
          {bgType === 'upload' && (
            <Form.Item label="Kéo thả hoặc chọn ảnh từ máy">
              {!previewUrl ? (
                <Upload.Dragger
                  beforeUpload={handleBeforeUpload}
                  showUploadList={false}
                  accept="image/*"
                >
                  <p className="ant-upload-drag-icon">
                    <UploadOutlined />
                  </p>
                  <p className="ant-upload-text">Nhấp hoặc kéo thả ảnh vào đây để chọn (Chưa upload)</p>
                  <p className="ant-upload-hint">Bạn sẽ được xem trước trước khi đẩy lên S3</p>
                </Upload.Dragger>
              ) : (
                <div style={{
                  border: '1px solid #d9d9d9',
                  borderRadius: 8,
                  padding: 12,
                  background: '#fafafa',
                  position: 'relative'
                }}>
                  <div style={{
                    width: '100%',
                    height: 200,
                    borderRadius: 4,
                    overflow: 'hidden',
                    marginBottom: 12,
                    boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                  }}>
                    <img src={previewUrl} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 200 }}>
                        {pendingFile?.name}
                      </span>
                    </div>

                    <Button block onClick={handleRemovePending} disabled={submitting}>
                      Chọn ảnh khác
                    </Button>
                  </div>
                </div>
              )}
            </Form.Item>
          )}
        </Form>
      </Drawer>
    </PageContainer>
  );
};

export default ThemeListPage;

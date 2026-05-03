import React, { useRef, useState, useEffect } from 'react';
import { ProTable, PageContainer, type ActionType, type ProColumns } from '@ant-design/pro-components';
import {
  Avatar, Badge, Button, Drawer, Form, Input, Modal, Select, Space,
  Tag, Tooltip, Typography, message, Tabs, Descriptions, Divider,
} from 'antd';
import {
  CheckCircleOutlined, CloseCircleOutlined,
  EyeOutlined, ThunderboltOutlined,
} from '@ant-design/icons';
import { adminApi } from '../../api/admin.api';
import { formatDate, formatRelativeTime, getFullName, getAvatarUrl } from '../../utils/formatters';
import {
  REPORT_CATEGORY_LABELS, REPORT_STATUS_LABELS, REPORT_PRIORITY_LABELS,
  REPORT_PRIORITY_COLORS, RESOLUTION_ACTION_LABELS,
} from '../../utils/constants';

const { TextArea } = Input;
const { Text } = Typography;

type ReportStatus = 'PENDING' | 'REVIEWING' | 'RESOLVED' | 'REJECTED' | 'ESCALATED';

interface ReportRecord {
  _id: string;
  reporterId: any;
  targetType: string;
  targetId: string;
  targetOwnerId?: any;
  category: string;
  reason: string;
  status: ReportStatus;
  priority: string;
  resolution?: any;
  assignedAdminId?: any;
  createdAt: string;
}

const statusTabs = [
  { key: 'PENDING', label: 'Chờ xử lý', color: '#F59E0B' },
  { key: 'RESOLVED', label: 'Đã xử lý', color: '#16A34A' },
  { key: 'REJECTED', label: 'Từ chối', color: '#94A3B8' },
];

const ReportListPage: React.FC = () => {
  const actionRef = useRef<ActionType>(undefined);
  const [activeTab, setActiveTab] = useState<ReportStatus>('PENDING');
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [detailDrawer, setDetailDrawer] = useState(false);
  const [selectedReport, setSelectedReport] = useState<any>(null);
  const [actionModal, setActionModal] = useState<{ type: string } | null>(null);
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const fetchCounts = async () => {
      try {
        const response: any = await adminApi.getReportStatusCounts();
        // Lấy dữ liệu từ response.data
        setStatusCounts(response?.data || response);
      } catch {}
    };
    fetchCounts();
  }, []);

  const openDetail = async (id: string) => {
    try {
      const response: any = await adminApi.getReportDetail(id);
      // Lấy dữ liệu từ response.data
      setSelectedReport(response?.data || response);
      setDetailDrawer(true);
    } catch {
      message.error('Không thể tải chi tiết báo cáo');
    }
  };



  const handleAction = async () => {
    if (!actionModal || !selectedReport) return;
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      const id = selectedReport._id;

      if (actionModal.type === 'resolve') {
        await adminApi.resolveReport(id, { action: values.action, note: values.note });
        message.success('Đã xử lý báo cáo');
      } else if (actionModal.type === 'reject') {
        await adminApi.rejectReport(id, values.reason);
        message.success('Đã từ chối báo cáo');
      }

      setActionModal(null);
      setDetailDrawer(false);
      actionRef.current?.reload();

      // refresh counts
      const response: any = await adminApi.getReportStatusCounts();
      setStatusCounts(response?.data || response);
    } catch (err: any) {
      if (err?.errorFields) return;
      message.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const columns: ProColumns<ReportRecord>[] = [
    {
      title: 'Người báo cáo',
      key: 'reporter',
      render: (_, r) => r.reporterId ? (
        <Space>
          <Avatar src={getAvatarUrl(r.reporterId.avatar)} size={28} />
          <div style={{ fontSize: 12 }}>
            <div style={{ fontWeight: 600 }}>{getFullName(r.reporterId)}</div>
            <div style={{ color: '#94A3B8' }}>{r.reporterId.phone}</div>
          </div>
        </Space>
      ) : <span style={{ color: '#CBD5E1' }}>—</span>,
    },
    {
      title: 'Loại đối tượng',
      dataIndex: 'targetType',
      width: 110,
      render: (_: unknown, r: ReportRecord) => {
        const cm: Record<string, string> = { POST: 'blue', USER: 'purple', COMMENT: 'cyan', STORY: 'orange' };
        return <Tag color={cm[r.targetType] || 'default'}>{r.targetType}</Tag>;
      },
    },
    {
      title: 'Danh mục',
      dataIndex: 'category',
      width: 150,
      render: (_: unknown, r: ReportRecord) => (
        <Tag style={{ fontSize: 11 }}>{REPORT_CATEGORY_LABELS[r.category] || r.category}</Tag>
      ),
    },
    {
      title: 'Lý do',
      dataIndex: 'reason',
      render: (_: unknown, r: ReportRecord) => (
        <Tooltip title={r.reason}>
          <Text style={{ fontSize: 13 }} ellipsis={{ tooltip: r.reason }}>
            {r.reason?.length > 60 ? r.reason.substring(0, 60) + '...' : r.reason}
          </Text>
        </Tooltip>
      ),
    },
    {
      title: 'Mức độ',
      dataIndex: 'priority',
      width: 110,
      render: (_: unknown, r: ReportRecord) => (
        <Tag color={REPORT_PRIORITY_COLORS[r.priority]}>{REPORT_PRIORITY_LABELS[r.priority]}</Tag>
      ),
    },
    {
      title: 'Thời gian',
      dataIndex: 'createdAt',
      width: 110,
      sorter: true,
      render: (_: unknown, r: ReportRecord) => (
        <Tooltip title={formatDate(r.createdAt)}>
          <span style={{ fontSize: 12, color: '#64748B' }}>{formatRelativeTime(r.createdAt)}</span>
        </Tooltip>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 250,
      fixed: 'right',
      render: (_, record) => (
        <Space size={8} wrap>
          <Button
            type="text"
            icon={<EyeOutlined style={{ color: '#475569' }} />}
            onClick={() => openDetail(record._id)}
            style={{ background: '#F1F5F9', borderRadius: 8, color: '#475569', fontWeight: 500 }}
          >
            Xem
          </Button>
          
          {record.status === 'PENDING' && (
            <>
              <Button
                type="text"
                icon={<CheckCircleOutlined style={{ color: '#16A34A' }} />}
                onClick={() => { openDetail(record._id); setActionModal({ type: 'resolve' }); form.resetFields(); }}
                style={{ background: '#F0FDF4', borderRadius: 8, color: '#16A34A', fontWeight: 500 }}
              >
                Xử lý
              </Button>
              <Button
                type="text"
                icon={<CloseCircleOutlined style={{ color: '#DC2626' }} />}
                onClick={() => { openDetail(record._id); setActionModal({ type: 'reject' }); form.resetFields(); }}
                style={{ background: '#FEF2F2', borderRadius: 8, color: '#DC2626', fontWeight: 500 }}
              >
                Từ chối
              </Button>
            </>
          )}
        </Space>
      ),
    },
  ];

  const tabItems = statusTabs.map(tab => ({
    key: tab.key,
    label: (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span>{tab.label}</span>
        {(statusCounts[tab.key] || 0) > 0 && (
          <Badge count={statusCounts[tab.key]} style={{ backgroundColor: tab.color }} size="small" />
        )}
      </div>
    ),
  }));

  return (
    <PageContainer title="Quản lý Báo cáo">
      <Tabs
        activeKey={activeTab}
        onChange={(key) => { setActiveTab(key as ReportStatus); actionRef.current?.reload(); }}
        items={tabItems}
        style={{ marginBottom: 16 }}
      />

      <ProTable<ReportRecord>
        actionRef={actionRef}
        rowKey="_id"
        headerTitle="Danh sách Báo cáo"
        params={{ status: activeTab }}
        request={async (params) => {
          const { current, pageSize, status, type, keyword } = params;
          const response: any = await adminApi.getReports({
            page: current,
            limit: pageSize,
            status,
            type,
            search: keyword,
          });
          
          const result = response?.data || response;
          return { 
            data: result?.data || [], 
            success: true, 
            total: result?.total || 0 
          };
        }}
        columns={columns}
        scroll={{ x: 1000 }}
        pagination={{
          pageSize: 20,
          showSizeChanger: true,
          style: { paddingRight: 24, paddingBottom: 24, marginTop: 16 },
          position: ['bottomRight']
        }}
        search={false}
        options={{
          reload: true,
          density: true,
          setting: true,
        }}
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

      {/* Detail Drawer */}
      <Drawer
        title="Chi tiết báo cáo"
        open={detailDrawer}
        onClose={() => { setDetailDrawer(false); setActionModal(null); }}
        width={520}
        footer={
          selectedReport && selectedReport.status === 'PENDING' && (
            <Space style={{ display: 'flex', justifyContent: 'flex-end', width: '100%' }}>
              <Button
                type="primary"
                style={{ background: '#16A34A' }}
                icon={<CheckCircleOutlined />}
                onClick={() => { setActionModal({ type: 'resolve' }); form.resetFields(); }}
              >Xử lý</Button>
              <Button
                danger
                icon={<CloseCircleOutlined />}
                onClick={() => { setActionModal({ type: 'reject' }); form.resetFields(); }}
              >Từ chối</Button>
            </Space>
          )
        }
      >
        {selectedReport && (
          <div>
            {/* Reporter */}
            <div style={{ padding: '12px 16px', background: '#F8FAFC', borderRadius: 8, marginBottom: 16 }}>
              <Text style={{ fontSize: 12, fontWeight: 600, color: '#64748B' }}>NGƯỜI BÁO CÁO</Text>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
                <Avatar src={getAvatarUrl(selectedReport.reporterId?.avatar)} size={36} />
                <div>
                  <div style={{ fontWeight: 600 }}>{getFullName(selectedReport.reporterId || {})}</div>
                  <div style={{ fontSize: 12, color: '#94A3B8' }}>{selectedReport.reporterId?.phone}</div>
                </div>
              </div>
            </div>

            <Descriptions size="small" column={2} bordered style={{ marginBottom: 16 }}>
              <Descriptions.Item label="Loại đối tượng">
                <Tag>{selectedReport.targetType}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Danh mục">
                <Tag>{REPORT_CATEGORY_LABELS[selectedReport.category]}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Mức độ">
                <Tag color={REPORT_PRIORITY_COLORS[selectedReport.priority]}>
                  {REPORT_PRIORITY_LABELS[selectedReport.priority]}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Trạng thái">
                <Tag>{REPORT_STATUS_LABELS[selectedReport.status]}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Thời gian" span={2}>
                {formatDate(selectedReport.createdAt)}
              </Descriptions.Item>
            </Descriptions>

            <div style={{ marginBottom: 16 }}>
              <Text strong style={{ fontSize: 13 }}>Lý do báo cáo:</Text>
              <div style={{ marginTop: 8, padding: '10px 14px', background: '#FFFBEB', borderRadius: 8, border: '1px solid #FDE68A', fontSize: 13 }}>
                {selectedReport.reason}
              </div>
            </div>

            {/* Target owner */}
            {selectedReport.targetOwnerId && (
              <div>
                <Text strong style={{ fontSize: 13 }}>Đối tượng bị báo cáo:</Text>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8, padding: '8px 12px', background: '#FFF1F2', borderRadius: 8, border: '1px solid #FCA5A5' }}>
                  <Avatar src={getAvatarUrl(selectedReport.targetOwnerId?.avatar)} size={32} />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{getFullName(selectedReport.targetOwnerId)}</div>
                    <div style={{ fontSize: 12, color: '#94A3B8' }}>{selectedReport.targetOwnerId.phone}</div>
                  </div>
                </div>
              </div>
            )}

            {/* Resolution */}
            {selectedReport.resolution && (
              <div style={{ marginTop: 16 }}>
                <Divider />
                <Text strong style={{ fontSize: 13 }}>Kết quả xử lý:</Text>
                <Descriptions size="small" column={1} style={{ marginTop: 8 }}>
                  <Descriptions.Item label="Hành động">
                    <Tag color="blue">{RESOLUTION_ACTION_LABELS[selectedReport.resolution.action]}</Tag>
                  </Descriptions.Item>
                  <Descriptions.Item label="Ghi chú">{selectedReport.resolution.note}</Descriptions.Item>
                  <Descriptions.Item label="Thời gian">{formatDate(selectedReport.resolution.resolvedAt)}</Descriptions.Item>
                </Descriptions>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Action Modal */}
      <Modal
        open={!!actionModal && !!selectedReport}
        title={
          actionModal?.type === 'resolve' ? '✅ Xử lý báo cáo' :
          '❌ Từ chối báo cáo'
        }
        onCancel={() => setActionModal(null)}
        onOk={handleAction}
        okText="Xác nhận"
        cancelText="Hủy"
        confirmLoading={submitting}
        okButtonProps={{ danger: actionModal?.type === 'reject' }}
        width={480}
      >
        <Form form={form} layout="vertical">
          {actionModal?.type === 'resolve' && (
            <>
              <Form.Item name="action" label="Hành động xử lý" rules={[{ required: true }]}>
                <Select placeholder="Chọn hành động">
                  {Object.entries(RESOLUTION_ACTION_LABELS).map(([val, label]) => (
                    <Select.Option key={val} value={val}>{label}</Select.Option>
                  ))}
                </Select>
              </Form.Item>
              <Form.Item name="note" label="Ghi chú" rules={[{ required: true }]}>
                <TextArea rows={3} placeholder="Ghi chú quyết định xử lý..." />
              </Form.Item>
            </>
          )}
          {actionModal?.type === 'reject' && (
            <Form.Item name="reason" label="Lý do" rules={[{ required: true }]}>
              <TextArea rows={3} placeholder="Lý do..." />
            </Form.Item>
          )}
        </Form>
      </Modal>
    </PageContainer>
  );
};

export default ReportListPage;

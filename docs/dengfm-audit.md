# 邓方鸣 H3CNE-RS+ 实验 × NetLab 命令适配核对

## H3C配置管理实验（12/12 通过）
来源：http://www.dengfm.com/15217173546931.html
- [PASS] (system) `save`
- [PASS] (system) `ftp server enable`
- [PASS] (system) `local-user wangdaye class manage`
- [PASS] (luser) `password simple 123456`
- [PASS] (luser) `authorization-attribute user-role level-15`
- [PASS] (luser) `service-type ftp`
- [PASS] (user) `reset saved-configuration`
- [PASS] (user) `reboot`
- [PASS] (user) `display current-configuration`
- [PASS] (user) `startup saved-configuration startup.cfg`
- [PASS] (user) `display cu`
- [PASS] (user) `display current-configuration`

## Telnet配置实验（8/8 通过）
来源：http://www.dengfm.com/15217173547053.html
- [PASS] (system) `telnet server enable`
- [PASS] (system) `local-user wangdaye class manage`
- [PASS] (luser) `password simple 123456`
- [PASS] (luser) `service-type telnet`
- [PASS] (luser) `authorization-attribute user-role level-15`
- [PASS] (system) `user-interface vty 0 4`
- [PASS] (vty) `authentication-mode scheme`
- [PASS] (vty) `user-role level-15`

## Vlan和Trunk实验（21/21 通过）
来源：http://www.dengfm.com/15217173547098.html
- [PASS] (system) `vlan 10`
- [PASS] (vlan) `vlan 20`
- [PASS] (system) `vlan 10`
- [PASS] (vlan) `vlan 20`
- [PASS] (system) `vlan 10`
- [PASS] (vlan) `port g1/0/1`
- [PASS] (vlan) `vlan 20`
- [PASS] (vlan) `port g1/0/2`
- [PASS] (system) `vlan 10`
- [PASS] (vlan) `port g1/0/1`
- [PASS] (vlan) `vlan 20`
- [PASS] (vlan) `port g1/0/2`
- [PASS] (system) `interface g1/0/3`
- [PASS] (interface) `port link-type trunk`
- [PASS] (interface) `port trunk permit vlan 10 20`
- [PASS] (system) `interface g1/0/3`
- [PASS] (interface) `port link-type trunk`
- [PASS] (interface) `port trunk permit vlan 10 20`
- [PASS] (user) `ping 192.168.1.2`
- [PASS] (user) `ping 192.168.1.3`
- [PASS] (user) `ping 192.168.1.4`

## STP实验（11/11 通过）
来源：http://www.dengfm.com/15217173547010.html
- [PASS] (system) `display stp`
- [PASS] (system) `display stp brief`
- [PASS] (system) `stp priority 4096`
- [PASS] (system) `display stp`
- [PASS] (system) `interface g1/0/2`
- [PASS] (interface) `stp cost 1000`
- [PASS] (system) `display stp brief`
- [PASS] (system) `interface g1/0/3`
- [PASS] (interface) `stp edged-port`
- [PASS] (system) `interface g1/0/4`
- [PASS] (interface) `stp edged-port`

## 交换机端口安全实验（17/17 通过）
来源：http://www.dengfm.com/15217173546729.html
- [PASS] (system) `dot1x`
- [PASS] (system) `interface g1/0/1`
- [PASS] (interface) `dot1x`
- [PASS] (system) `interface g1/0/2`
- [PASS] (interface) `dot1x`
- [PASS] (system) `interface g1/0/3`
- [PASS] (interface) `dot1x`
- [PASS] (system) `local-user wangdaye class network`
- [PASS] (luser) `password simple 123456`
- [PASS] (luser) `service-type lan-access`
- [PASS] (system) `port-isolate group 1`
- [PASS] (system) `interface g1/0/1`
- [PASS] (interface) `port-isolate enable group 1`
- [PASS] (system) `interface g1/0/2`
- [PASS] (interface) `port-isolate enable group 1`
- [PASS] (system) `interface g1/0/3`
- [PASS] (interface) `port-isolate enable group 1`

## 链路聚合实验（12/12 通过）
来源：http://www.dengfm.com/15217173546771.html
- [PASS] (system) `interface Bridge-Aggregation 1`
- [PASS] (system) `interface g1/0/1`
- [PASS] (interface) `port link-aggregation group 1`
- [PASS] (system) `interface g1/0/2`
- [PASS] (interface) `port link-aggregation group 1`
- [PASS] (system) `display link-aggregation verbose`
- [PASS] (system) `interface Bridge-Aggregation 1`
- [PASS] (interface) `port link-type trunk`
- [PASS] (interface) `port trunk permit vlan all`
- [PASS] (system) `interface g1/0/1`
- [PASS] (interface) `shutdown`
- [PASS] (user) `ping 192.168.1.2`

## DHCP实验（6/6 通过）
来源：http://www.dengfm.com/15217173546852.html
- [PASS] (system) `dhcp enable`
- [PASS] (system) `dhcp server ip-pool 1`
- [PASS] (dhcp-pool) `network 192.168.1.0 mask 255.255.255.0`
- [PASS] (dhcp-pool) `gateway-list 192.168.1.254`
- [PASS] (dhcp-pool) `dns-list 202.103.24.68 202.103.0.117`
- [PASS] (system) `dhcp server forbidden-ip 192.168.1.10 192.168.1.20`

## DHCP中继实验（11/11 通过）
来源：http://www.dengfm.com/15217173546890.html
- [PASS] (system) `dhcp enable`
- [PASS] (system) `dhcp server ip-pool 1`
- [PASS] (dhcp-pool) `network 192.168.2.0 mask 255.255.255.0`
- [PASS] (dhcp-pool) `gateway-list 192.168.2.254`
- [PASS] (dhcp-pool) `dns-list 202.103.24.68 202.103.0.117`
- [PASS] (system) `dhcp enable`
- [PASS] (system) `interface g0/1`
- [PASS] (interface) `dhcp select relay`
- [PASS] (interface) `dhcp relay server-address 192.168.1.1`
- [PASS] (system) `ip route-static 0.0.0.0 0 192.168.1.2`
- [PASS] (user) `ping 192.168.1.1`

## 单臂路由实验（15/15 通过）
来源：http://www.dengfm.com/15218913624002.html
- [PASS] (system) `vlan 10`
- [PASS] (vlan) `port g1/0/1`
- [PASS] (vlan) `vlan 20`
- [PASS] (vlan) `port g1/0/2`
- [PASS] (system) `interface g1/0/3`
- [PASS] (interface) `port link-type trunk`
- [PASS] (interface) `port trunk permit vlan 10 20`
- [PASS] (system) `interface g0/0.1`
- [PASS] (interface) `vlan-type dot1q vid 10`
- [PASS] (interface) `ip address 192.168.1.254 24`
- [PASS] (system) `interface g0/0.2`
- [PASS] (interface) `vlan-type dot1q vid 20`
- [PASS] (interface) `ip address 192.168.2.254 24`
- [PASS] (system) `display ip routing-table`
- [PASS] (user) `ping 192.168.2.1`

## 三层交换实验（10/10 通过）
来源：http://www.dengfm.com/15218938239693.html
- [PASS] (system) `vlan 10`
- [PASS] (vlan) `port g1/0/1`
- [PASS] (vlan) `vlan 20`
- [PASS] (vlan) `port g1/0/2`
- [PASS] (system) `interface Vlan-interface 10`
- [PASS] (interface) `ip address 192.168.1.254 24`
- [PASS] (system) `interface Vlan-interface 20`
- [PASS] (interface) `ip address 192.168.2.254 24`
- [PASS] (system) `display ip routing-table`
- [PASS] (user) `ping 192.168.2.1`

## 静态路由实验（11/11 通过）
来源：http://www.dengfm.com/15218954034420.html
- [PASS] (system) `ip route-static 192.168.2.0 24 10.2.2.2`
- [PASS] (system) `ip route-static 192.168.2.0 24 10.3.3.3`
- [PASS] (system) `ip route-static 192.168.1.0 24 10.4.4.4`
- [PASS] (system) `ip route-static 192.168.1.0 24 10.1.1.1`
- [PASS] (system) `ip route-static 192.168.3.0 24 10.1.1.4`
- [PASS] (system) `ip route-static 192.168.3.0 24 10.5.5.5`
- [PASS] (system) `ip route-static 192.168.3.0 24 10.6.6.5`
- [PASS] (system) `ip route-static 192.168.3.0 24 10.4.4.4`
- [PASS] (system) `ip route-static 0.0.0.0 0 10.5.5.4`
- [PASS] (system) `ip route-static 0.0.0.0 0 10.6.6.4`
- [PASS] (system) `ip route-static 192.168.2.0 24 10.4.4.3`

## RIP实验（24/24 通过）
来源：http://www.dengfm.com/15223252294186.html
- [PASS] (system) `rip 1`
- [PASS] (rip) `version 2`
- [PASS] (rip) `undo summary`
- [PASS] (rip) `network 172.16.0.0`
- [PASS] (rip) `network 192.168.1.0`
- [PASS] (system) `rip 1`
- [PASS] (rip) `version 2`
- [PASS] (rip) `undo summary`
- [PASS] (rip) `network 192.168.1.0`
- [PASS] (rip) `network 192.168.2.0`
- [PASS] (system) `rip 1`
- [PASS] (rip) `version 2`
- [PASS] (rip) `undo summary`
- [PASS] (rip) `network 172.16.0.0`
- [PASS] (rip) `network 192.168.2.0`
- [PASS] (interface) `rip summary-address 172.16.0.0 23`
- [PASS] (interface) `rip summary-address 172.16.2.0 23`
- [PASS] (system) `display ip routing-table`
- [PASS] (rip) `silent-interface g0/1`
- [PASS] (rip) `silent-interface g0/2`
- [PASS] (rip) `silent-interface g0/1`
- [PASS] (rip) `silent-interface g0/2`
- [PASS] (interface) `rip authentication-mode simple plain runtime`
- [PASS] (interface) `rip authentication-mode simple plain runtime`

## OSPF实验（27/27 通过）
来源：http://www.dengfm.com/15223948387054.html
- [PASS] (system) `ospf 1 router-id 1.1.1.1`
- [PASS] (ospf) `area 0`
- [PASS] (ospf-area) `network 1.1.1.1 0.0.0.0`
- [PASS] (ospf-area) `network 100.1.1.0 0.0.0.255`
- [PASS] (ospf-area) `area 1`
- [PASS] (ospf-area) `network 100.3.3.0 0.0.0.255`
- [PASS] (system) `ospf 1 router-id 2.2.2.2`
- [PASS] (ospf) `area 0`
- [PASS] (ospf-area) `network 2.2.2.2 0.0.0.0`
- [PASS] (ospf-area) `network 100.1.1.0 0.0.0.255`
- [PASS] (ospf-area) `network 100.2.2.0 0.0.0.255`
- [PASS] (system) `ospf 1 router-id 3.3.3.3`
- [PASS] (ospf) `area 0`
- [PASS] (ospf-area) `network 3.3.3.3 0.0.0.0`
- [PASS] (ospf-area) `network 100.2.2.0 0.0.0.255`
- [PASS] (ospf-area) `area 2`
- [PASS] (ospf-area) `network 100.4.4.0 0.0.0.255`
- [PASS] (system) `ospf 1 router-id 4.4.4.4`
- [PASS] (ospf) `area 1`
- [PASS] (ospf-area) `network 4.4.4.4 0.0.0.0`
- [PASS] (ospf-area) `network 100.3.3.0 0.0.0.255`
- [PASS] (system) `ospf 1 router-id 5.5.5.5`
- [PASS] (ospf) `area 2`
- [PASS] (ospf-area) `network 5.5.5.5 0.0.0.0`
- [PASS] (ospf-area) `network 100.4.4.0 0.0.0.255`
- [PASS] (system) `display ospf peer`
- [PASS] (system) `display ip routing-table`

## ACL实验（19/19 通过）
来源：http://www.dengfm.com/15224008623463.html
- [PASS] (system) `acl basic 2000`
- [PASS] (acl) `rule deny source 192.168.1.0 0.0.0.255`
- [PASS] (system) `interface g0/2`
- [PASS] (interface) `packet-filter 2000 outbound`
- [PASS] (system) `acl advanced 3000`
- [PASS] (acl) `rule deny tcp source 192.168.1.1 0 destination 192.168.3.1 0 destination-port range 20 21`
- [PASS] (acl) `rule deny tcp source 192.168.1.2 0 destination 192.168.3.1 0 destination-port eq 23`
- [PASS] (system) `interface g0/1`
- [PASS] (interface) `packet-filter 3000 inbound`
- [PASS] (system) `acl advanced 3000`
- [PASS] (acl) `rule deny ip source 192.168.2.0 0.0.0.255 destination 192.168.3.1 0`
- [PASS] (system) `interface g0/2`
- [PASS] (interface) `packet-filter 3000 inbound`
- [PASS] (system) `ping 192.168.2.3`
- [PASS] (system) `telnet 192.168.3.1`
- [PASS] (system) `ftp 192.168.3.1`
- [PASS] (system) `ftp 192.168.3.1`
- [PASS] (system) `telnet 192.168.3.1`
- [PASS] (system) `ping 192.168.3.1`

## NAT实验（15/15 通过）
来源：http://www.dengfm.com/15224108539750.html
- [PASS] (system) `acl basic 2000`
- [PASS] (acl) `rule permit source 192.168.1.0 0.0.0.255`
- [PASS] (acl) `rule permit source 192.168.2.0 0.0.0.255`
- [PASS] (system) `nat address-group 1`
- [PASS] (nat-group) `address 100.1.1.1 100.1.1.1`
- [PASS] (system) `interface g0/1`
- [PASS] (interface) `nat outbound 2000 address-group 1`
- [PASS] (user) `ping 100.2.2.3`
- [PASS] (system) `acl basic 2000`
- [PASS] (acl) `rule permit source 192.168.1.0 0.0.0.255`
- [PASS] (system) `interface g0/0`
- [PASS] (interface) `nat outbound 2000`
- [PASS] (user) `ping 100.1.1.1`
- [PASS] (interface) `nat server protocol tcp global current-interface 20 21 inside 192.168.1.10 20 21`
- [PASS] (user) `ftp 100.1.1.1`

## VLAN路由实验（9/9 通过）
来源：http://www.dengfm.com/15262705218309.html
- [PASS] (system) `interface Vlan-interface 10`
- [PASS] (interface) `ip address 100.1.1.1 24`
- [PASS] (system) `interface Vlan-interface 20`
- [PASS] (interface) `ip address 100.2.2.1 24`
- [PASS] (system) `ospf router-id 1.1.1.1`
- [PASS] (ospf) `area 0`
- [PASS] (ospf-area) `network 100.1.1.0 0.0.0.255`
- [PASS] (ospf-area) `network 100.2.2.0 0.0.0.255`
- [PASS] (ospf-area) `network 1.1.1.1 0.0.0.0`

总计：228/228